# De Menor Imports

Loja de moda masculina em HTML5, CSS e JavaScript ES modules. Não usa framework frontend nem etapa de build. O site pode ser publicado no GitHub Pages; o Firebase é usado apenas para Authentication e Firestore. Os pedidos são preparados no site e enviados pelo cliente à loja via WhatsApp; não há pagamento nem confirmação de pedido no site.

## Publicar no GitHub Pages

1. Crie um repositório público no GitHub, por exemplo `de-menor-imports`.
2. Copie o conteúdo desta pasta para a raiz do repositório (incluindo `.github/workflows/deploy-pages.yml` e `.nojekyll`) e envie para a branch `main` ou `master`.
3. No GitHub, abra **Settings → Pages** e selecione **GitHub Actions** como origem. O workflow publica o site automaticamente após cada push.
4. A URL deste site é `https://mendessrd.github.io/De-Menor-Imports/`. O painel administrativo está em `https://mendessrd.github.io/De-Menor-Imports/admin/`. O domínio `github.io` usado para configurar o Firebase é `mendessrd.github.io`.
5. Cadastre `mendessrd.github.io` em **Firebase Authentication → Settings → Authorized domains**. A configuração Firebase deve continuar no arquivo `assets/js/firebase-config.js`.

Os links e imagens locais usam URLs relativas à localização do módulo, então funcionam mesmo quando o repositório é publicado dentro do subcaminho `/<NOME-DO-REPOSITORIO>/`. No GitHub Pages não há servidor Firebase Hosting: publique regras/índices do Firestore separadamente pelo Firebase CLI, quando necessário.

## Executar localmente

Sirva esta pasta por HTTP (módulos ES não funcionam de forma confiável via `file://`):

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000`. Sem Firebase configurado, o catálogo apresenta estado vazio e a autenticação fica indisponível. O checkout pelo WhatsApp funciona sem login ou Firebase e não cria uma compra fictícia.

## Configuração do Firebase

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/).
2. Em Authentication, ative o provedor **E-mail/senha** e configure os domínios autorizados; crie o Firestore. O provedor Telefone/SMS não é usado pelo site.
3. Registre um aplicativo Web e substitua todos os valores demonstrativos em `assets/js/firebase-config.js` pelos valores do console. `apiKey`, `projectId` e `appId` são configuração pública do app web; não coloque tokens de serviço nesse arquivo.
4. App Check é opcional neste projeto; `appCheckSiteKey` pode permanecer como placeholder enquanto o App Check não estiver sendo imposto no Firestore.
5. Selecione o projeto Firebase usando o Firebase CLI:

   ```sh
   firebase login
   firebase use --add
   ```

6. Publique as regras e os índices do Firestore:

   ```sh
   firebase deploy --only firestore:rules,firestore:indexes
   ```

O site é publicado pelo GitHub Actions no GitHub Pages. Não é necessário executar `firebase deploy --only hosting` para este projeto.

As regras estão fechadas por padrão para dados não listados. Clientes só leem produtos/categorias ativos e seus próprios pedidos. Escritas de produto/categoria exigem o custom claim `admin: true`; o checkout atual não grava pedidos no Firestore. A equipe administrativa pode atualizar apenas o status de expedição de pedidos existentes, e as transições são verificadas pelas regras do Firestore.

Este projeto não implanta Cloud Functions, que exigiriam habilitar faturamento. Se a função antiga `updateFulfillmentStatus` já tiver sido implantada, exclua-a no Firebase Console em Functions para evitar manter um serviço que o site não usa mais.

### Cadastro e login por e-mail

No cadastro, o cliente informa nome, e-mail e senha. No login, usa e-mail e senha; há também recuperação de senha por e-mail. Isso evita o envio de SMS. Use uma senha com pelo menos 8 caracteres.

Se já tiver sido criada alguma conta pela autenticação por telefone, ela não é convertida automaticamente para e-mail/senha. Perfis e permissões administrativas permanecem vinculados ao UID antigo até serem migrados por um ambiente confiável com Firebase Admin SDK.

### Autorizar a primeira conta administrativa

Crie a conta com e-mail/senha e, em um ambiente administrativo confiável (por exemplo, Firebase Admin SDK no Cloud Shell), defina o custom claim para o UID dessa conta:

```js
await getAuth().setCustomUserClaims("UID_DA_CONTA", { admin: true });
```

Importe `getAuth` do Firebase Admin SDK nesse ambiente. Não adicione essa operação ao navegador nem distribua uma chave de service account. A pessoa deve sair e entrar novamente para atualizar o token.

Após uma nova entrada, a conta administrativa exibirá a aba **Painel admin** em Minha conta e em Meus pedidos. Essa aba é adicionada somente quando o token autenticado contém `admin: true`.

## Imagens locais dos produtos

As imagens ficam no próprio projeto, em `assets/img/products/`; não são enviadas ao Firebase Storage. O painel ainda salva os dados do produto no Firestore, mas o campo de imagens recebe apenas os nomes dos arquivos, um por linha.

1. Copie os arquivos JPG, PNG ou WEBP para `assets/img/products/`, por exemplo `camisa-preta-frente.webp`.
2. No cadastro/edição do produto no painel, informe `camisa-preta-frente.webp` no campo **Imagens do produto**. Para várias imagens, informe um nome por linha.
3. Publique os arquivos novos junto com o site por meio de um push para a branch `main`, que dispara o workflow do GitHub Pages.

Use nomes simples, sem espaços ou subpastas, e prefira imagens WebP otimizadas. O painel não consegue gravar arquivos no projeto publicado; por isso, primeiro adicione as imagens à pasta do projeto e depois referencie seus nomes. Para produtos que já tenham URLs do Firebase Storage, copie os arquivos para a pasta local e substitua as referências no painel antes de remover os arquivos antigos.

## Pedidos pelo WhatsApp

O checkout monta uma mensagem para o WhatsApp oficial da loja com os itens e variações do carrinho, subtotal estimado, dados de entrega e forma de pagamento escolhida. O cliente precisa revisar a mensagem e tocar em **Enviar** no WhatsApp; abrir o aplicativo não envia nem confirma o pedido. A equipe confirma disponibilidade, preço final, frete e pagamento diretamente com o cliente.

- Número e formas de pagamento são definidos em `assets/js/store-config.js`. O número atual é `5571981743605` (código do país + número, apenas dígitos).
- As opções atuais são Pix, cartão de crédito, cartão de débito e dinheiro/combinar no WhatsApp. A seleção expressa apenas a preferência do cliente; o site não coleta dados de cartão, não cobra, não registra o pedido e não baixa estoque.
- O subtotal usa os preços salvos no navegador e é apenas uma estimativa. Confirme valores e estoque com a loja antes de aceitar o pedido.
- O checkout funciona como visitante. Os dados preenchidos são incluídos na mensagem pré-preenchida direcionada ao WhatsApp informado acima; não são salvos no Firebase pelo checkout.

## O que já está implementado

- Homepage responsiva e identidade visual, navegação móvel e metadados SEO iniciais.
- Catálogo inicial limitado a **Camisas** e **Shorts** na vitrine, página de produto e checkout; as categorias iniciais podem ser criadas pelo painel administrativo.
- Catálogo Firebase com filtros de categoria, tamanho e cor, além de carregamento progressivo.
- Página individual de produto com variações obrigatórias e validação de estoque exibido.
- Carrinho em `localStorage`, com linhas distintas por tamanho/cor.
- Cadastro e login por e-mail e senha com Firebase Auth; perfil e listagem de pedidos usando Firestore. Pedidos enviados por WhatsApp não aparecem automaticamente no histórico da conta.
- Aba **Painel admin** visível em Minha conta e Meus pedidos somente para usuários com a claim `admin: true`.
- Painel administrativo protegido por custom claim, CRUD de produtos com referências a imagens locais, categorias, consulta de pedidos/clientes e transições de expedição validadas pelas regras do Firestore.
- Regras Firestore que protegem os dados e validam as transições administrativas, além da configuração de Hosting.

## Ainda precisa ser configurado ou concluído

- Os principais serviços já foram configurados no projeto publicado. Confirme periodicamente a configuração do domínio autorizado, das regras do Firestore, da claim administrativa e do número/forma de contato do WhatsApp. Cadastro/login exige que E-mail/senha esteja habilitado no Firebase Authentication.
- Authentication por e-mail/senha evita cobrança de SMS, mas Firebase não é ilimitado: Firestore e Hosting têm cotas gratuitas. Não implante Cloud Functions nem habilite faturamento se precisar manter o projeto no plano gratuito; confira os limites atuais do Firebase Console.
- A loja ainda precisa confirmar disponibilidade, preços finais, frete e pagamento manualmente no WhatsApp; o site não recebe pagamentos.
- Newsletter está deliberadamente desabilitada até haver serviço e política de consentimento/privacidade.
- Política de privacidade, termos de compra, trocas, canais oficiais, redes sociais, domínio do sitemap e dados empresariais precisam ser fornecidos pela loja antes do lançamento.
- Cupons, gerenciamento/edição de endereços salvos, imagens de categoria e relatórios detalhados ainda não estão implementados.

## Publicação

Configure o domínio autorizado `mendessrd.github.io` no Firebase, cadastre produtos/categorias reais e confirme o WhatsApp em `assets/js/store-config.js`. Confira as regras no Firebase Emulator Suite antes de expor a loja e combine um processo para a equipe acompanhar e atender as mensagens recebidas.
