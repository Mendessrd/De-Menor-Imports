# De Menor Imports

Loja virtual de moda masculina desenvolvida com HTML, CSS e JavaScript puro. O projeto não usa frameworks nem etapa de build e pode ser executada diretamente por um servidor estático.

## Como o site funciona

### Loja

- Exibe a página inicial, categorias e produtos vindos do Firebase Firestore.
- Permite buscar produtos e filtrar por categoria, tamanho, cor e preço.
- A página de produto permite selecionar tamanho, cor e quantidade.
- O carrinho fica salvo no navegador com `localStorage`.
- O checkout prepara uma mensagem com os produtos e dados de entrega e abre o WhatsApp da loja.

O site não recebe pagamentos, não confirma pedidos e não baixa estoque automaticamente. Confirmar disponibilidade, preço, frete e pagamento é feito diretamente com o cliente pelo WhatsApp.

### Conta do cliente

O cadastro, login, recuperação de senha e logout usam Firebase Authentication.

Na área da conta, o usuário pode:

- Visualizar e alterar seus dados.
- Consultar pedidos associados ao seu cadastro.
- Encerrar a sessão.

Pedidos enviados pelo WhatsApp não são cadastrados automaticamente no histórico da conta.

### Área administrativa

O painel administrativo é protegido por uma custom claim do Firebase:

```text
admin: true
```

Somente contas com essa permissão podem acessar o painel.

A área administrativa permite:

- Cadastrar, editar e excluir produtos.
- Definir preços, tamanhos, cores e estoque das variações.
- Vincular imagens locais da pasta `assets/img/products/`.
- Associar produtos a qualquer categoria ativa, que também aparece na loja.
- Criar, editar e excluir categorias.
- Consultar pedidos e clientes.
- Atualizar o status de expedição dos pedidos.

Para usuários administradores, aparece uma aba chamada **Painel admin** em “Minha conta” e “Meus pedidos”. Ela leva diretamente ao painel em:

```text
https://mendessrd.github.io/De-Menor-Imports/admin/
```

## Firebase

O projeto usa:

- Firebase Authentication para contas.
- Firebase Firestore para produtos, categorias, usuários e pedidos.
- Firebase Security Rules para bloquear alterações públicas indevidas.

O painel exige `admin: true` no token do usuário. Clientes não podem definir preços, estoque ou confirmar seus próprios pagamentos.

O arquivo público `assets/js/firebase-config.js` contém apenas a configuração do aplicativo web. Senhas e chaves privadas de conta de serviço não devem ser adicionadas ao projeto frontend.

## WhatsApp

O número e as formas de pagamento são configurados em `assets/js/store-config.js`.

O checkout não processa pagamentos e não coleta dados completos de cartão. Ao tocar em enviar, o cliente revisa a mensagem no WhatsApp e inicia a conversa com a loja.

## Publicação

O site publicado está em:

```text
https://mendessrd.github.io/De-Menor-Imports/
```

Cada push na branch `main` executa o GitHub Actions e atualiza o GitHub Pages.

Para publicar uma nova imagem local de produto:

1. Adicionar o arquivo em `assets/img/products/`.
2. Informar o nome do arquivo no produto pelo painel.
3. Enviar o arquivo e as alterações para a branch `main`.

## Executar localmente

Na pasta do projeto:

```sh
python3 -m http.server 8000
```

Acesse:

```text
http://localhost:8000
```
