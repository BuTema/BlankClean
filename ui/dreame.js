// Only the submitted login travels over the native pipe. Robot choices use array indices.
window.dreameUI = (() => {
  const form = $('#dhForm'),
    picker = $('#dhPicker'),
    password = $('#dhPassword')
  const submit = $('#dhSubmit'),
    account = $('#dhAccount')
  $('#dhRegion').value = bcLanguage === 'ru' ? 'ru' : 'eu'
  function reset() {
    account.value = password.value = ''
    form.hidden = false
    picker.hidden = true
    submit.disabled = false
    $('#dhList').replaceChildren()
  }
  function show(devices) {
    form.hidden = true
    picker.hidden = false
    response(
      devices.length
        ? phrase('Выберите робота, чтобы прочитать его состояние.', 'Select a robot to read its status.')
        : phrase('Роботов нет. Проверьте регион аккаунта.', 'No robots found. Check your account region.'),
    )
    devices.forEach((d, index) => {
      const button = document.createElement('button')
      const title = document.createElement('strong'),
        detail = document.createElement('small')
      const supported = d.supported && Object.hasOwn(dreameModels, d.model)
      title.textContent = d.name || d.model
      detail.textContent =
        (supported ? dreameModels[d.model] : tr('Нет профиля для этой модели')) + ' · ' + d.model
      button.append(title, detail)
      if (!supported) {
        button.disabled = true
        button.dataset.unsupported = '1'
      } else button.onclick = () => pair('dreame', index)
      $('#dhList').append(button)
    })
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (privacyUI.blocked || authBusy || submit.disabled || tab !== 'dreame') return
    const epoch = ++authVersion
    submit.disabled = true
    response(phrase('Получаю список из Dreamehome…', 'Getting devices from Dreamehome…'))
    try {
      const request = invoke('dreame_begin', {
        region: $('#dhRegion').value,
        account: account.value.trim(),
        password: password.value,
      })
      password.value = ''
      await request
      if (epoch === authVersion) readQR(epoch)
    } catch (error) {
      if (epoch === authVersion) {
        cancelQR()
        response(error)
      }
    }
  }
  $('#dhAgain').onclick = () => changeTab('dreame')
  return { reset, show }
})()
