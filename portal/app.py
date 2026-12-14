"""Local Dustline account service. Run setup-admin before opening /admin."""
import getpass, json, os, re, secrets, sqlite3, sys, time
from contextlib import closing
from pathlib import Path
from urllib.parse import urlparse
from flask import Flask, request, jsonify, abort, send_from_directory, g
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__, static_folder=None)
app.config['MAX_CONTENT_LENGTH'] = 2_000_000
root = Path(__file__).resolve().parents[1]
data = Path(os.environ.get('DUSTLINE_DATA', str(Path.home() / '.dustline-portal')))
data.mkdir(parents=True, exist_ok=True)
def db():
    if 'db' not in g:
        g.db = sqlite3.connect(data / 'portal.sqlite')
        g.db.row_factory = sqlite3.Row
    return g.db
@app.teardown_appcontext
def close(_):
    if 'db' in g: g.db.close()
with app.app_context():
    db().executescript("""
    create table if not exists players(name text primary key, password text not null, admin integer default 0, blocked integer default 0, progress text);
    create table if not exists sessions(token text primary key, name text, expires integer);
    create table if not exists links(id integer primary key, site text, donation text);
    insert or ignore into links values(1,'','');
    """)
origins={'http://dustline.localhost','https://dustline.localhost','http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4188'}
@app.before_request
def protect():
    if request.host.split(':')[0] not in {'127.0.0.1','localhost'}: abort(403)
    origin=request.headers.get('Origin')
    if origin and origin not in origins: abort(403)
    if request.method=='POST' and not request.is_json: abort(415)
@app.after_request
def headers(r):
    if request.path.startswith('/api/'): r.headers['Cache-Control']='no-store'
    if request.headers.get('Origin') in origins:
        r.headers.update({'Access-Control-Allow-Origin':request.headers['Origin'],'Vary':'Origin','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
    return r
def player(admin=False):
    token=request.headers.get('Authorization','').removeprefix('Bearer ')
    row=db().execute('select p.* from players p join sessions s on s.name=p.name where token=? and expires>? and not blocked',(token,time.time())).fetchone()
    if not row: abort(401)
    if admin and not row['admin']: abort(403)
    return row
def credentials(body):
    name=str(body.get('name','')).strip().lower()
    pw=body.get('password','')
    if not re.fullmatch('[a-z0-9_.-]{3,32}',name) or not isinstance(pw,str) or not 10<=len(pw)<=128: abort(400)
    return name,pw
@app.post('/api/<any(register,login):action>')
def auth(action):
    name,pw=credentials(request.json)
    if action=='register':
        try:
            db().execute('insert into players(name,password) values(?,?)',(name,generate_password_hash(pw)));db().commit()
        except sqlite3.IntegrityError: abort(409)
    row=db().execute('select * from players where name=?',(name,)).fetchone()
    if not row or row['blocked'] or not check_password_hash(row['password'],pw): abort(401)
    token=secrets.token_urlsafe(32)
    db().execute('delete from sessions where expires<?',(time.time(),))
    db().execute('insert into sessions values(?,?,?)',(token,name,time.time()+86400));db().commit()
    return jsonify(token=token,name=name,admin=bool(row['admin']))
@app.post('/api/logout')
def logout():
    db().execute('delete from sessions where token=?',(request.headers.get('Authorization','').removeprefix('Bearer '),));db().commit()
    return jsonify(ok=True)
@app.route('/api/save',methods=['GET','POST'])
def save():
    row=player()
    if request.method=='POST':
        progress=request.json
        if not isinstance(progress,dict) or not isinstance(progress.get('set'),dict) or not isinstance(progress.get('owned'),dict): abort(400)
        db().execute('update players set progress=? where name=?',(json.dumps(progress),row['name']));db().commit()
    return jsonify(json.loads(row['progress']) if request.method=='GET' and row['progress'] else None)
@app.route('/api/links',methods=['GET','POST'])
def links():
    if request.method=='POST':
        player(True)
        urls=[request.json.get(k,'').strip() for k in ('site','donation')]
        if any(url and (urlparse(url).scheme!='https' or not urlparse(url).hostname) for url in urls): abort(400)
        db().execute('update links set site=?,donation=? where id=1',urls);db().commit()
    return jsonify(dict(db().execute('select site,donation from links').fetchone()))
@app.route('/api/players',methods=['GET','POST'])
def players():
    player(True)
    if request.method=='POST':
        name=request.json['name']
        db().execute('update players set blocked=? where name=? and admin=0',(int(bool(request.json['blocked'])),name))
        db().execute('delete from sessions where name in (select name from players where name=? and blocked=1)',(name,));db().commit()
    return jsonify([dict(r) for r in db().execute('select name,admin,blocked,progress is not null as saved from players order by name')])
@app.route('/api/player/<name>/progress',methods=['GET','POST'])
def manage_progress(name):
    player(True)
    row=db().execute('select progress from players where name=?',(name,)).fetchone()
    if row is None: abort(404)
    if request.method=='POST':
        updated=request.json
        if not isinstance(updated,dict) or not all(isinstance(updated.get(k),dict) for k in ('set','owned','best')): abort(400)
        db().execute('update players set progress=? where name=?',(json.dumps(updated),name));db().commit()
        return jsonify(ok=True)
    return jsonify(json.loads(row['progress']) if row['progress'] else None)
@app.get('/admin')
def admin_page(): return send_from_directory(root/'portal','admin.html')
@app.get('/')
@app.get('/<path:path>')
def game(path='index.html'): return send_from_directory(root/'web/dist',path)
if __name__=='__main__':
    if 'setup-admin' in sys.argv:
        with app.app_context():
            name,pw=credentials(dict(name=input('Usuário administrador: '),password=getpass.getpass('Senha (10 a 128 caracteres): ')))
            db().execute('insert into players(name,password,admin) values(?,?,1) on conflict(name) do update set password=excluded.password,admin=1,blocked=0',(name,generate_password_hash(pw)))
            db().execute('delete from sessions where name=?',(name,));db().commit()
    else: app.run(host='127.0.0.1',port=4188)
