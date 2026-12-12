<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/hero-dark-ru.png"><img src="docs/art/hero-light-ru.png" width="100%" alt="BlankClean — управление роботами-пылесосами Xiaomi с компьютера"></picture>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/tbhworld/BlankClean?label=release&amp;style=flat&amp;labelColor=303b4b&amp;color=2272d5"></a>  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="downloads" src="https://img.shields.io/github/downloads/tbhworld/BlankClean/total?label=downloads&amp;style=flat&amp;labelColor=303b4b&amp;color=187990"></a>  <a href="https://github.com/tbhworld/BlankClean/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/tbhworld/BlankClean?label=stars&amp;style=flat&amp;labelColor=303b4b&amp;color=966716"></a>  <a href="https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml"><img alt="build" src="https://img.shields.io/github/actions/workflow/status/tbhworld/BlankClean/desktop.yml?label=build&amp;style=flat&amp;labelColor=303b4b&amp;color=238458"></a>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean-macOS-arm64.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/mac-dark.png"><img src="docs/art/mac-light.png" width="31.3%" alt="Скачать для macOS · Apple silicon"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean_1.0.0_x64-setup.exe"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/win-dark.png"><img src="docs/art/win-light.png" width="31.3%" alt="Скачать для Windows · x64"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean_1.0.0_amd64.AppImage"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/linux-dark.png"><img src="docs/art/linux-light.png" width="31.3%" alt="Скачать для Linux · AppImage"></picture></a>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/latest">Все версии</a> &nbsp; · &nbsp; <a href="#подключение">Подключение</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/issues/new">Сообщить об ошибке</a>
</p>

## Что умеет BlankClean

<p align="center">
  <a href="docs/overview-ru.png"><img width="48.5%" src="docs/overview-ru.png" alt="Управление роботом"></a>&nbsp; <a href="docs/map-ru.png"><img width="48.5%" src="docs/map-ru.png" alt="Карта квартиры"></a>
</p>

**Управление по Wi-Fi.** Найдите робота в домашней сети, проверьте заряд и выберите комнаты. Если включён автовход, BlankClean попробует найти сохранённого робота даже после смены IP-адреса.

**Карта и маршруты.** Вращайте 3D-план, смотрите повтор уборки и проверяйте, где робот проехал несколько раз. Для свежей карты нужна совместимая модель и вход в Xiaomi Home. Сохранённый план доступен без облака.

**Аналитика и диагностика.** Сравнивайте время уборок, следите за износом щёток и фильтра, проверяйте показания в режиме чтения.

## Подключение

1. Подключите настроенного робота и компьютер к одной домашней сети. Если система запросит доступ к локальной сети, разрешите его для BlankClean.
2. Нажмите **Подключить → Рядом** и выберите устройство. Если роутер блокирует поиск, откройте **IP и токен**.
3. Для локального управления без входа в Xiaomi Home введите токен miIO из 32 шестнадцатеричных символов. Автопоиск определяет только адрес робота. На совместимых моделях также можно войти по QR-коду на вкладке **Xiaomi Home**.
4. Сохраните подключение и включите **Автовход при запуске**, чтобы восстановить связь после перезапуска. Команды уборки автоматически не повторяются.

В режиме **Демо** можно всё посмотреть без робота. Чтобы сменить язык, нажмите **значок монитора → Язык интерфейса**. Если смена языка может прервать временное подключение или текущую задачу, выбор применится при следующем запуске.

<details>
<summary><strong>Скачать и установить</strong></summary>

| Система | Пакет | Где хранится подключение |
| --- | --- | --- |
| macOS 14+ · Apple silicon | [ZIP](https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean-macOS-arm64.zip) | Связка ключей |
| Windows x64 · WebView2 | [EXE](https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean_1.0.0_x64-setup.exe) или [MSI](https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean_1.0.0_x64_en-US.msi) | Диспетчер учётных данных |
| Linux x86-64 | [AppImage](https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean_1.0.0_amd64.AppImage), [DEB](https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean_1.0.0_amd64.deb) или [RPM](https://github.com/tbhworld/BlankClean/releases/download/v1.0.0/BlankClean-1.0.0-1.x86_64.rpm) | Secret Service |

Версия для Mac подписана локально без нотариализации Apple. Установщики для Windows без подписи издателя. В Linux для сохранения входа разблокируйте Secret Service. Если хранилище недоступно, подключение работает в текущем сеансе.

Для проверки целостности скачанного пакета сравните его хеш SHA-256 со значением из файла `SHA256SUMS` на [странице релиза](https://github.com/tbhworld/BlankClean/releases/latest). Счётчик учитывает скачивания всех файлов релизов, включая `SHA256SUMS`. Один человек может скачать несколько файлов.

</details>

<details>
<summary><strong>Совместимые модели и работа без облака</strong></summary>

В каталоге 173 профиля. Набор функций зависит от модели, прошивки и локального протокола. На настоящем S40 Pro с Mac проверено обнаружение и чтение состояния. Сборки для Windows и Linux прошли тесты с имитатором. На скриншотах показаны демоданные.

Для выбора комнат достаточно, чтобы робот передал их список. Загрузку карты из облака можно выключить через **Подключение → Карта из Xiaomi Home**. Настройки самого робота при этом сохраняются. Откройте **Карта → План на Mac** или **План на компьютере**, чтобы импортировать снимок экрана или сохранить карту. BlankClean также может взять план из записанного маршрута. На статичном плане выделение зон отключено.

Меню в строке состояния, виджет, голосовое управление и «Быстрые команды» доступны только в macOS. Пульт экспериментальный. Держите робота в поле зрения и проверяйте его остановку.

</details>

<details>
<summary><strong>Конфиденциальность и отчёты об ошибках</strong></summary>

Запись маршрутов включается отдельно. Она сохраняет до 20 карт. Их можно удалить в истории. Для удаления отдельной копии откройте локальный план. После удаления подключения сводки, сценарии и планы остаются на компьютере.

Проверяйте отчёт перед отправкой. Не публикуйте токены, QR-коды, адреса, планы квартиры или личные журналы.

</details>

## Разработка

[Сборка из исходников](docs/build.md) · [Проверки](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) · [Лицензии сторонних компонентов](licenses/)

BlankClean — независимый проект, не связанный с Xiaomi. В приложении использованы Rust, Tauri, Swift, Python, Three.js, открытые профили [MIoT](https://miot-spec.org/miot-spec-v2/instances?status=all) и код [ha-xiaomi-vacuum](https://github.com/roquerodrigo/ha-xiaomi-vacuum) и [xiaomi-vacuum-sdk](https://github.com/roquerodrigo/xiaomi-vacuum-sdk).
