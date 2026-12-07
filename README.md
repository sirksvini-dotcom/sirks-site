# SIRKS — Atualização Studio V17

## Atualizar a publicação existente (Vercel)
1. Extraia o ZIP inteiro em uma pasta nova.
2. Abra o terminal nessa pasta (onde estão package.json e vercel.json).
3. Execute `npx vercel link --project sirks-deploy-vercel` e selecione a equipe/projeto já existente. NÃO crie um novo projeto.
4. Execute `npx vercel --prod`.
5. Acesse `https://sirks-deploy-vercel.vercel.app/sks` e entre com o login administrativo atual.

As variáveis de ambiente permanecem no projeto existente da Vercel. O código utiliza as mesmas tabelas e DATABASE_URL: não exclua o banco, não apague tabelas e não execute uma nova migração destrutiva. O deploy não modifica as publicações existentes. A sincronização do YouTube preserva os materiais editados.

## O que mudou
- Link administrativo removido do menu público; rota /sks com login obrigatório e noindex.
- Busca e filtros no Studio; editor de materiais individuais com nome, tipo, descrição, conteúdo e nome do arquivo. É possível adicionar, remover e reordenar os materiais, editar publicações, publicar ou transformar em rascunho.
- Entrega dos materiais com menu por tipo e visualização, copiar, baixar texto/Markdown ou abrir link. Não inclui upload de arquivos binários (ZIP, PDF, imagens).
- Favicon e ícone móvel com o retrato de Vinícius.
- Integração do Instagram não foi alterada.

## Validação
Sintaxe JavaScript validada. O fluxo de interface foi executado no Chromium com API simulada e predicado de rota simulado (login, criação/edição, cadastro e entrega); navegação HTTP e banco real bloqueados no ambiente de teste. Valide o deploy real após a publicação, especialmente /sks e o salvamento de um recurso.

O repositório GitHub informado estava vazio; esta versão é entregue como ZIP completo, sem credenciais de conexão. Para usar GitHub no futuro, envie os arquivos ao repositório privado e conecte-o ao projeto existente da Vercel. Recomenda-se configurar ADMIN_PASSWORD com uma nova senha, e rotacionar quaisquer credenciais compartilhadas anteriormente.

## Configuração anterior (referência)
# SIRKS — Deploy na Vercel

## Instalação
1. Extraia este ZIP. Envie todos os arquivos da pasta para um repositório privado no GitHub. Importe o repositório na Vercel (Framework Other, output public).
2. Configure as variáveis DATABASE_URL, YOUTUBE_API_KEY, SESSION_SECRET e CRON_SECRET na Vercel antes do deploy. Use credenciais rotacionadas. Gere dois segredos independentes com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Não envie .env ao GitHub.
3. O backend tenta criar as tabelas automaticamente no primeiro acesso ao banco. Se necessário, execute schema.sql no SQL Editor do Neon.
4. Abra /#admin. E-mail: sirqueiravinni@gmail.com. Senha inicial: a solicitada na conversa, armazenada somente como hash scrypt no backend. Configure ADMIN_PASSWORD com uma senha nova para substituir a inicial; ADMIN_EMAIL é opcional.
5. Clique em Sincronizar YouTube. A sincronização diária está configurada no vercel.json.

## Validação
Antes de receber leads reais, teste login, logout, acesso sem sessão, sincronização, cadastro e desbloqueio de recursos, edição e CSV. Não houve teste de conexão real ou deploy. Instagram, campanhas, verificação de contatos e upload binário ainda não estão implementados. Revise privacidade e controles de abuso antes de produção.


## V18 — URLs amigáveis
- Publicações existentes recebem um slug automaticamente no primeiro acesso ao catálogo; novos vídeos recebem um slug após a sincronização.
- Exemplo: `https://sirks.com.br/br/guia-openbot`. O Studio permite editar e copiar o link.
- URLs antigas com `/#video/ID` são convertidas no navegador. Slugs anteriores redirecionam para o atual.
- As páginas de vídeo têm metadados SEO/Open Graph gerados no servidor, sem publicar valores de recursos protegidos.
- A migração cria a tabela `sirks_video_slugs` automaticamente; mantenha `DATABASE_URL` e as outras variáveis existentes.
- Para atualizar via Git, copie os arquivos do ZIP por cima dos arquivos da pasta do repositório existente, sem apagar `.git`, e execute `git add .`, `git commit -m "V18 - URLs amigaveis"`, `git push origin main`.
