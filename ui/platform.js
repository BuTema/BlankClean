const platform = (() => {
  const agent = navigator.userAgent
  const name = /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : 'macOS'
  const isMac = name === 'macOS'
  if (!isMac) {
    document.documentElement.dataset.platform = name
    for (const node of document.querySelectorAll(
      '#languageResult + p, #macPanel .dialogButtons, #voiceInfo, #macPanel details, #macPanel label:has(#away)',
    ))
      node.hidden = true
    document.querySelector('#macPanel h2').textContent = 'BlankClean · ' + name
  }
  return { name, isMac }
})()
