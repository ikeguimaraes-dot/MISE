# MISE Print Frêneze

O app abre a tela de etiquetas da Frêneze no MISE Backoffice da KPH. A tela usa o login, o catálogo e as regras de validade do MISE. O formulário recebe produto, categoria, método de conservação e responsável. A prévia fica à direita no modo paisagem.

## Android

No diretório `android`, use Java 17 ou 21, Android SDK 35 e Gradle 8.9.

```sh
gradle :app:assembleDebug
gradle :app:assembleRelease
```

A versão de distribuição precisa ser assinada com a chave da Frêneze antes de entrar no site. O identificador é `br.com.mise.print.freneze`. Selecione a impressora Bluetooth no cabeçalho da tela. O app lista os dispositivos pareados e oferece acesso às configurações do Android para parear uma impressora TSPL Bluetooth Classic (SPP). A seleção é salva no aparelho, e o botão de impressão envia a etiqueta diretamente à impressora escolhida.

Use **Adicionar ao carrinho** para reunir etiquetas de produtos diferentes. No **Carrinho**, revise as cópias e toque em **Imprimir tudo (Bluetooth)**. O MISE confere as etiquetas no servidor e envia o lote à impressora selecionada. As etiquetas recentes e o comando para limpar a fila também ficam nesse painel.

## iOS

Abra `ios/MisePrint.xcodeproj` no Xcode, selecione a equipe de assinatura e arquive o alvo `MisePrint` com um destino genérico iOS. A distribuição usa um app próprio no App Store Connect com o identificador `br.com.mise.print.freneze`. Convide os testadores da Frêneze para esse app no TestFlight.

O iPhone e o iPad usam AirPrint com um documento de 60 × 60 mm. A impressora precisa aceitar esse formato e estar disponível no AirPrint.

## Site de instalação

`distribution/index.html` é a versão editável da página atual de instalação. A seção Frêneze mostra a disponibilidade por plataforma. Ao preparar a publicação, preserve o APK existente do MISE 0.6.2. Na seção Frêneze, vincule o APK assinado da unidade e o acesso ao TestFlight depois que cada versão estiver disponível.

Valide a impressão de uma etiqueta física em cada plataforma antes de anunciar a disponibilidade para a equipe.
