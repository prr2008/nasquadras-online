# Fio no X

Durante uma cobertura, os posts com **X** marcado vão direto pela API do X, cada um respondendo ao anterior. Assim o jogo fica num fio só. Fora da cobertura, o X continua pelo Buffer.

## No dia do jogo

1. A abertura (detalhes do jogo, último confronto, campanhas) pode sair agendada pelo Buffer como um fio.
2. No app, toque em **Iniciar cobertura** e dê o nome do jogo.
3. Na barra da cobertura, toque em **🔗 Continuar fio no X** e cole o link do **último** post da abertura (ex.: o 5/5).
4. Publique normalmente com o X marcado: cada post responde ao anterior.
5. Fixe o 1º post no perfil. No intervalo e no final, cite o 1º post com "Fio da cobertura 👇" para o fio voltar ao feed.
6. No fim, toque em **Encerrar**. Uma cobertura nova começa um fio novo.

Se não ligar um fio, o primeiro post da cobertura abre um fio novo no X.

## O que vai no fio direto

- Texto e até 4 fotos (até 5 MB cada).
- **Vídeo não vai**: o post sai só com o texto. Para vídeo, poste pelo app do X respondendo ao último post do fio.

## Custo

A API do X é paga por uso, com créditos comprados no developer.x.com (app NasQuadras, plano Pay Per Use):

- Post sem link: cerca de **US$ 0,015**. Uma cobertura de 20 posts sai por uns US$ 0,30.
- Post **com link**: cerca de **US$ 0,20**. Evite links no fio; divulgue a matéria pelo Buffer, num post separado.
- O preço das fotos e os valores atuais estão na página de preços do X (docs.x.com). Dá para pôr um limite de gastos no console.

## Configuração (já feita)

No Worker da Cloudflare, em Settings → Variables and Secrets, como **Secret**:

| Nome | De onde vem (developer.x.com → app NasQuadras → Keys and tokens) |
|---|---|
| `X_API_KEY` | Consumer Key |
| `X_API_SECRET` | Consumer Secret |
| `X_ACCESS_TOKEN` | Access Token da @prr2008 |
| `X_ACCESS_SECRET` | Access Token Secret |

- O app precisa estar em **Read and write** (User authentication settings). O Access Token tem que mostrar "Read and write".
- Se trocar a permissão ou gerar de novo a Consumer Key, gere de novo o Access Token e atualize os dois `X_ACCESS_*`.
- Bearer Token e chaves OAuth 2.0 não são usados.
- Para conferir as chaves sem publicar nada: abra **/api/x/check** com o app logado. O certo é `{"ok":true,"username":"prr2008"}`.

## Erros comuns

- **Sem permissão para publicar**: o token foi gerado antes do "Read and write". Gere de novo.
- **Chaves inválidas**: confira os 4 secrets na Cloudflare.
- **Texto igual a um post recente**: o X recusa posts repetidos. Mude alguma coisa.
- **Limite atingido**: créditos acabaram ou limite de gastos. Confira o console do X.
