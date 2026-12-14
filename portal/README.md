# Portal local do Dustline Rally

Instale o Python e execute `python -m pip install -r portal/requirements.txt`. Abra **Configurar administrador.bat** para definir um usuário e uma senha exclusivos. Depois abra **Iniciar portal local.bat** e mantenha a janela aberta enquanto usa o serviço. O jogo web fica em http://127.0.0.1:4188/ e a administração em http://127.0.0.1:4188/admin. O EXE usa o mesmo serviço neste PC.

A tela Minha conta permite cadastrar-se, entrar, salvar uma cópia da carreira e restaurá-la em outro cliente do mesmo portal. Visitantes usam o salvamento habitual do jogo. Fantasmas individuais ficam no aparelho. O administrador pode configurar os links de site e doação, consultar, bloquear e reativar jogadores e editar a cópia de progresso salva na conta. Bloquear encerra as sessões da conta. Use novamente o configurador local para recuperar a senha administrativa.

O banco SQLite fica em `%USERPROFILE%\.dustline-portal\portal.sqlite`. Para fazer backup, pare o serviço e copie o banco. Esta versão atende somente conexões locais. A hospedagem pública, o acesso entre PCs e as partidas online dependem da futura implantação.
