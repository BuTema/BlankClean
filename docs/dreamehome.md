# BlankClean 1.1.5 · Dreamehome beta

This local build adds an independent connection for robots configured in the Dreamehome app. It has been tested with synthetic devices and responses. Live sign-in, MQTT and robot commands still need confirmation on an L50s Pro Ultra. Standard TLS clients are used, so some regional endpoints may be incompatible.

## Try it

1. Open **Connect → Dreamehome**. If the tab is missing, check **Settings → Privacy → Local only**. This mode prevents all Dreamehome traffic.
2. Select the region used for the Dreamehome account. Enter the account login and password. QR sign-in and third-party single sign-on are unavailable here.
3. Choose a robot from the list. The first request reads the robot's status. No cleaning command is sent by pairing. Compare the battery, state, time and area with the official app. Models without a matching profile are disabled.
4. Open **Connection**. MQTT indicates a broker subscription. HTTPS indicates periodic polling. The refresh button requests current readings directly from the cloud.
5. If it is safe to run the robot, try Start, Pause, Resume, Stop and Return to base. If a command times out, check the official app before trying it again. BlankClean does not automatically retry commands.
6. Disconnect, choose a different robot, enable **Local only** or quit to end the session. Restarting requires a new sign-in.

The password is used to sign in directly to Dreame. Session tokens stay in the local helper process. No BlankClean cloud service is used. Devices are selected by list index. The app can store local activity under a pseudonymous robot identifier. Compatibility checks should only include the model code, region, OS, app version, connection mode and which steps succeeded. Keep account details, device identifiers, passwords, tokens and raw network responses private.

## Scope

The eight [model identifiers](../bridge/dreame_models.json) cover seven L50s Pro Ultra variants and the L50s Pro Ultra Complete. [Device reference](https://dv.tasshack.com/guide/more/supported-devices) · [Protocol reference](https://github.com/Tasshack/dreame-vacuum/tree/fec086caf064f2681e8bcc7be20a0d0ef54f444d) · [Upstream MIT notice](../licenses/dreame-vacuum.txt) · [Eclipse Paho notice](../licenses/paho-mqtt.txt).

Maps, room selection, docking station actions, manual driving, local diagnostics and automatic cleaning on departure are unavailable for this provider. The existing Xiaomi Home and local miIO connections remain separate.

## Русский

В тестовой версии 1.1.5 откройте **Подключить → Dreamehome**. Укажите регион, логин и пароль от Dreamehome, затем выберите робота. В режиме **Только локальная сеть** вкладка скрыта. Для подключения не нужны IP и токен miIO.

Сначала сравните состояние, заряд, время и площадь с приложением Dreamehome. Подключение само по себе уборку не запускает. В окне **Подключение** видно, получает ли программа данные через MQTT или опрашивает облако по HTTPS. Кнопка обновления запрашивает свежие показания.

Доступны старт, пауза, продолжение, остановка и возврат на базу. Если подтверждение команды не пришло, сначала проверьте состояние в Dreamehome. Карты, комнаты и команды станции пока недоступны.

Команды идут через облако Dreame. Пароль не сохраняется. Отключение, смена робота, переход в локальный режим и выход из программы завершают сеанс. История активности может остаться на компьютере. Работа с реальным устройством и аккаунтом ещё не подтверждена. Для обратной связи достаточно модели, региона, версии ОС и результата каждого шага. Пароли, идентификаторы устройств и токены присылать не нужно.
