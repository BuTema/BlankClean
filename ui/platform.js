const platform = (() => {
  const agent = navigator.userAgent
  const name = /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : 'macOS'
  const isMac = name === 'macOS'
  if(!isMac) {
    document.documentElement.dataset.platform=name
    for(const node of document.querySelectorAll('#macPanel > p:first-of-type, #macPanel .dialogButtons, #voiceInfo, #macPanel details, #macPanel label:has(#away)'))node.hidden=true
    const button=document.getElementById('mac')
    button.title='Настройки приложения'
    button.setAttribute('aria-label',button.title)
    document.querySelector('#macPanel h2').textContent='BlankClean · '+name
  }
  return {name,isMac}
})()
