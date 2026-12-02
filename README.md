# YesCred

Landing page estática publicada no GitHub Pages. O formulário de contato usa um
Cloudflare Worker para encaminhar somente nome e telefone ao Telegram. O CPF não
é solicitado nem armazenado.

O simulador calcula parcelas somente de juros sobre o valor original; o principal
não é amortizado no valor exibido e deve ser tratado separadamente na contratação.
O valor solicitado é digitado em campo numérico (de R$ 1.000 a R$ 50.000), e a
estimativa é recalculada automaticamente conforme o valor muda.

## Configurar o canal de contato

O formulário fica desativado enquanto o endpoint do Worker não estiver configurado;
nenhum dado é enviado nesse estado.

1. Crie um bot no Telegram e obtenha o token e o `chat_id` que receberá as mensagens.
   Não coloque esses valores no HTML, no repositório ou em mensagens públicas.
2. Instale e autentique o Wrangler com sua conta Cloudflare.
3. Configure os segredos do Worker:

   ```sh
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   ```

4. Publique o Worker:

   ```sh
   npx wrangler deploy
   ```

5. Configure a URL HTTPS `*.workers.dev` exibida pelo Wrangler no atributo
   `content` de `<meta name="contact-api-url">` em `index.html`, e publique a
   página novamente.

O Worker aceita requisições somente da origem do site, exige consentimento,
aplica limite de cinco tentativas por IP a cada minuto e não grava os dados.
As mensagens enviadas ao Telegram contêm apenas nome e telefone. O envio
automático só fica ativo depois da configuração dos segredos e da URL.

## Testes

```sh
node --test worker/contact-worker.test.mjs
```
