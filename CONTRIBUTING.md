# Contributing to BlankClean

English and Russian are both welcome. You can help by checking a model, describing a bug or submitting code. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Test a model or report a bug

1. Check [existing issues](https://github.com/tbhworld/BlankClean/issues). If needed, [choose a report form](https://github.com/tbhworld/BlankClean/issues/new/choose).
2. Include the model code, BlankClean version, OS and connection method. Say which readings or commands worked on real hardware and which were simulated. See the [Dreamehome guide](docs/dreamehome.md) for a read-only first check.
3. Leave out passwords, tokens, QR codes, device IDs, addresses, maps and raw logs. For security concerns, use the [private reporting process](SECURITY.md).

## Submit a change

- Fork the repository, branch from main and keep each pull request focused. See [Build and test](docs/build.md) for the toolchain and exact commands.
- Use synthetic devices and responses in tests. Pairing and discovery should never trigger a physical action. Keep model-specific actions limited to verified capabilities.
- Update the English and Russian UI together. Check both languages in demo mode. For visual changes, use demo data in screenshots.
- Run the checks relevant to your change. For Rust, run the formatting check and release tests. For cloud changes, run both Python suites. For interface changes, run the matching Playwright tests. Describe gaps and any hardware testing in the pull request.
- Preserve third-party notices and identify any new dependencies and their licenses. BlankClean contributions are made under the [MIT license](LICENSE).

## Как помочь проекту

Можно [предложить новую модель, сообщить об ошибке или проблеме доступности](https://github.com/tbhworld/BlankClean/issues/new/choose). Укажите версию приложения, ОС, код модели и способ подключения. Отделяйте результаты на настоящем роботе от проверок на симуляторе. Не присылайте токены, QR-коды, карты, сетевые адреса и полные журналы. Для уязвимостей используйте [приватный канал](SECURITY.md).

Для правок создайте ветку от main в своём форке. [Соберите и проверьте](docs/build.md) изменённую часть. Для интерфейса проверьте оба языка. Укажите в запросе на слияние, что изменилось и что удалось проверить. Для скриншотов используйте деморежим.
