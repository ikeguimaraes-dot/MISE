# MISE Print Frêneze

Os apps iOS e Android usam a tela `/mise-print/freneze` do MISE Backoffice. O acesso usa a sessão do MISE e o servidor carrega os responsáveis ativos da unidade. O app precisa de internet para consultar a validade e registrar cada etiqueta.

## Android

No diretório `android`, use Java 17 ou 21, Android SDK 35 e Gradle 8.9.

```sh
gradle :app:assembleDebug
gradle :app:assembleRelease
```

A versão de distribuição precisa ser assinada com a chave da Frêneze antes de entrar no site. O identificador é `br.com.mise.print.freneze`. Para imprimir, pareie uma impressora TSPL Bluetooth Classic (SPP) no Android. O app pede a permissão ao preparar a primeira impressão e mantém a última impressora usada com sucesso.

## iOS

Abra `ios/MisePrint.xcodeproj` no Xcode, selecione a equipe de assinatura e arquive o alvo `MisePrint` com um destino genérico iOS. A distribuição usa um app próprio no App Store Connect com o identificador `br.com.mise.print.freneze`. Convide os testadores da Frêneze para esse app no TestFlight.

O iPhone e o iPad usam AirPrint com um documento de 60 × 60 mm. A impressora precisa aceitar esse formato e estar disponível no AirPrint.

## Site de instalação

`distribution/index.html` é a versão editável da página atual de instalação. A seção Frêneze mostra a disponibilidade por plataforma. Ao preparar a publicação, preserve o APK existente do MISE 0.6.2. Na seção Frêneze, vincule o APK assinado da unidade e o acesso ao TestFlight depois que cada versão estiver disponível.

Valide a impressão de uma etiqueta física em cada plataforma antes de anunciar a disponibilidade para a equipe.
