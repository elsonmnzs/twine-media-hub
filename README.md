# Twine Media Hub

Repositório web de mídias educacionais para a disciplina **Recursos Tecnológicos no Ensino do Português**. A interface é estática e editável; o armazenamento e o catálogo são fornecidos pelo Supabase.

## Recursos incluídos

- Upload de imagens (JPG, PNG, GIF, WebP), áudios (MP3, WAV, OGG, M4A) e vídeos (MP4, WebM).
- Limite configurado de 25 MB por arquivo e até 5 arquivos por envio.
- Nome do estudante e descrição da mídia.
- Catálogo pesquisável e filtros por tipo.
- Pré-visualização de imagens e players de áudio/vídeo.
- Link público e botões para copiar ou abrir cada arquivo.
- Exemplos de HTML para inserir as mídias no Twine.
- Interface responsiva em português.

## Arquitetura gratuita inicial

- **Frontend:** Cloudflare Pages (plano gratuito), servindo os arquivos estáticos.
- **Arquivos e catálogo:** Supabase Free (bucket público + tabela PostgreSQL).
- **Capacidade de referência do Supabase Free:** 1 GB de armazenamento de arquivos e limite máximo de 50 MB por arquivo, sujeito às regras e alterações do fornecedor. O projeto limita cada envio a 25 MB. O plano gratuito pode pausar projetos após período de inatividade e possui cotas de transferência; confira os limites vigentes antes de iniciar a turma.

A interface não precisa ser reescrita para trocar o backend no futuro: a integração está concentrada em `app.js` e nos nomes definidos em `config.js`.

## Instalação do backend (Supabase)

1. Crie uma conta em https://supabase.com/ e um projeto gratuito.
2. No painel do projeto, abra **SQL Editor**.
3. Copie e execute todo o conteúdo de `supabase/schema.sql`.
4. Abra **Project Settings → API** (ou a área de API Keys) e copie a Project URL e a chave pública `anon`/publishable. **Nunca use `service_role` ou secret key no navegador.**
5. Abra `config.js` e substitua os dois valores de exemplo:

```js
window.TWINE_MEDIA_CONFIG = {
  supabaseUrl: "https://SEU-PROJETO.supabase.co",
  supabaseAnonKey: "SUA_CHAVE_PUBLICA",
  bucket: "twine-media",
  table: "media_assets",
  maxFileSizeMB: 25,
  maxFilesPerUpload: 5
};
```

6. Salve e teste a pasta localmente ou publique-a no Cloudflare Pages.

## Publicação no Cloudflare Pages

1. Crie uma conta em https://dash.cloudflare.com/.
2. Faça upload do repositório para um repositório Git (GitHub, por exemplo).
3. No painel Cloudflare, entre em **Workers & Pages → Create → Pages → Connect to Git**.
4. Escolha o repositório. Como é um site estático sem etapa de build, deixe o comando de build vazio e use `.` como diretório de saída (ou publique por upload direto da pasta).
5. Conclua a publicação. O Cloudflare fornecerá um endereço `*.pages.dev`.

Para testar antes de publicar, abra a pasta com um servidor local estático. Por exemplo, com Python instalado, execute `python -m http.server 8000` na pasta e acesse `http://localhost:8000`.

## Segurança e privacidade — leia antes de divulgar

Esta primeira versão implementa **upload público anônimo** para facilitar a atividade em sala. Qualquer pessoa que conheça o endereço do site poderá enviar arquivos, e os arquivos enviados ficam publicamente acessíveis. O script SQL não concede permissões públicas para editar ou excluir arquivos, mas as políticas públicas de inclusão não oferecem autenticação individual, cotas por estudante ou proteção robusta contra abuso.

Recomendações para uso real:

- Faça um piloto com poucos estudantes antes de divulgar o endereço para toda a turma.
- Não permita envio de dados pessoais, documentos, material protegido sem autorização ou conteúdo sensível.
- Monitore o consumo do Supabase e desative temporariamente os uploads se houver abuso.
- Para uma turma maior ou uso continuado, a próxima melhoria recomendada é autenticação por estudante, limite por usuário, fila de moderação e painel administrativo com exclusão segura.
- Os links são públicos: não envie conteúdo que precise permanecer privado.
- O armazenamento gratuito é limitado; vídeos podem consumir a cota rapidamente. Oriente os estudantes a comprimir os arquivos e usar vídeos curtos.

## Estrutura do projeto

```text
twine-media-hub/
├── index.html              # Interface
├── styles.css              # Identidade visual e responsividade
├── app.js                  # Upload, catálogo, filtros e cópia de links
├── config.js               # URL/chave pública e limites configuráveis
├── supabase/
│   └── schema.sql          # Bucket, tabela e políticas RLS
└── README.md               # Instalação, publicação e manutenção
```

## Ajustes futuros

- Autenticação de estudantes e professor.
- Limite de espaço por estudante e quota total visível.
- Moderação e exclusão de arquivos pelo professor.
- Coleções por turma, grupo ou projeto.
- Upload resumível para arquivos maiores.
- Exportação de catálogo CSV e estatísticas de uso.
- Migração do armazenamento para outro provedor, mantendo a interface.

## Compatibilidade com Twine

Os exemplos HTML estão disponíveis na seção “Use sua mídia no Twine”. O HTML pode ser usado em histórias Harlowe e SugarCube; detalhes de comportamento podem variar conforme o formato e as políticas do navegador. O endereço público do arquivo deve ser usado como URL direta, não como link para uma página de visualização.
