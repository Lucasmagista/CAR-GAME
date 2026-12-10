from pathlib import Path
p=Path('Dustline Rally (Copy).html')
s=p.read_text(encoding='utf-8')
s=s.replace("  const VOICE_RANK = [/Google UK English Male/i, /Daniel.*(Enhanced|Premium)/i, /Arthur/i, /Microsoft (Ryan|Thomas) Online/i, /Daniel/i, /Oliver/i, /Microsoft (Ryan|George|Thomas)/i, /Google UK English Female/i, /(Serena|Kate|Martha|Stephanie).*(Enhanced|Premium)/i, /Microsoft (Sonia|Libby|Maisie) Online/i, /Serena|Kate|Martha|Sonia|Libby|Hazel|Susan/i];\n",'')
s=s.replace("      let sc = /pt[-_]BR/i.test(v.lang) ? 60 : 10;","      let sc = 60;")
s=s.replace("  A.setVoice = (on) => { voiceOn = !!on; if (!on) { try { if (SS) SS.cancel(); for (const x of vsrc) x.stop(); vsrc = []; vEnd = 0; } catch (e) { /* fine */ } } };","  A.setVoice = (on) => { voiceOn = !!on; if (!on && SS) SS.cancel(); };")
a=s.index('  // The recorded co-driver:')
b=s.index('  // fallback: the device',a)
s=s[:a]+"  A.voiceKind = () => SS ? 'device' : 'none';\n  A.call = (keys, idle) => { if (voiceOn) speak(keys.map(k => PT_CALLS[k] || k).join(', '), idle); };\n  A.voiceBusy = () => !!(SS && (SS.speaking || SS.pending));\n"+s[b:]
a=s.index('// ==== 61_voice.js ====')
b=s.index('// ==== 65_career.js ====',a)
s=s[:a]+s[b:]
s=s.replace("  'Co-driver voice':'Voz do navegador',","  'Co-driver voice':'Voz do copiloto',")
s=s.replace("  'Car reset +3s':'Carro recolocado: +3 s',","  'Car reset +3s':'Carro recolocado: +3 s',\n  'Finish top ':'Termine entre os ',\n  'Painting the ground':'Preparando o terreno',")
s=s.replace("const TOD_NAME = { day: 'Day', sunset: 'Sunset', dusk: 'Dusk', night: 'Night' }, WX_NAME = { clear: 'Clear', rain: 'Rain', snow: 'Snowfall', fog: 'Fog', sand: 'Sandstorm' };","const TOD_NAME = { day: 'Dia', sunset: 'Pôr do sol', dusk: 'Crepúsculo', night: 'Noite' }, WX_NAME = { clear: 'Céu limpo', rain: 'Chuva', snow: 'Neve', fog: 'Neblina', sand: 'Tempestade de areia' };")
s=s.replace("return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);","return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2).replace('.', ',');")
s=s.replace("function fmtDelta(d) { return (d < 0 ? '-' : '+') + Math.abs(d).toFixed(2); }","function fmtDelta(d) { return (d < 0 ? '-' : '+') + Math.abs(d).toFixed(2).replace('.', ','); }")
s=s.replace("return '--:--.--';","return '--:--,--';")
s=s.replace("(r.gap > 0 ? '+' + r.gap.toFixed(2) : '')","(r.gap > 0 ? '+' + r.gap.toFixed(2).replace('.', ',') : '')")
s=s.replace("kmOf(m.len).toFixed(1) + ' km'","kmOf(m.len).toFixed(1).replace('.', ',') + ' km'")
s=s.replace("big = n.hp ? 'HP' : n.sq ? 'SQ' : String(n.sev); small = (n.dir < 0 ? 'esquerda' : 'direita') + (n.long ? ' longa' : '') + (n.hp ? ' cotovelo' : n.sq ? ' fechada' : '');","big = n.hp ? 'COT' : n.sq ? '90°' : String(n.sev); small = n.hp ? 'Cotovelo à ' + (n.dir < 0 ? 'esquerda' : 'direita') : n.sq ? 'Curva fechada à ' + (n.dir < 0 ? 'esquerda' : 'direita') : (n.dir < 0 ? 'Esquerda' : 'Direita') + (n.long ? ' longa' : '');")
replacements={
"rally: 'Lakeland Rally'":"rally: 'Rali dos Lagos'",
"rally: 'Rally dei Colli'":"rally: 'Rali das Colinas'",
"rally: 'Savanna Rally'":"rally: 'Rali da Savana'",
"rally: 'Rally Vinterland'":"rally: 'Rali Vinterland'",
"rally: 'Rallye des Dunes'":"rally: 'Rali das Dunas'",
"rally: 'Touge Rally'":"rally: 'Rali Touge'",
"name: 'Acacia Plains'":"name: 'Planícies das Acácias'",
"name: 'Kopje Run'":"name: 'Rota dos Kopjes'",
"name: 'Sakura Ridge'":"name: 'Serra das Cerejeiras'",
"name: 'Kawa Valley'":"name: 'Vale Kawa'",
"name: 'Midnight Touge'":"name: 'Touge da Meia-Noite'",
"Sequência de grampos ao pôr do sol.":"Sequência de curvas fechadas ao pôr do sol.",
"Retas longas. Acelere e atenção às curvas leves.":"Retas longas. Acelere, mas fique atento às curvas abertas.",
"Dunas abertas. Manter o embalo é essencial.":"Dunas abertas. Manter o embalo é essencial."
}
for a,b in replacements.items():
 if a not in s: print('MISSING',a)
 else: s=s.replace(a,b)
p.write_text(s,encoding='utf-8')
