// The deployed-site preview runs the application's own React views in an
// isolated document. Only the generated local assets are needed at runtime.
(() => {
  const base = new URL('.', document.currentScript.src)
  const memory = { view: 'grid', profiles: null }
  let release
  window.mountDeploy = (container, options = {}) => {
    release?.()
    const frame = document.createElement('iframe')
    frame.title = '我的部署'
    frame.allow = 'clipboard-write'
    frame.style.cssText = 'display:block;flex:1 1 auto;min-height:0;min-width:0;width:100%;height:100%;border:none'
    frame.studio = { ...options, memory }
    frame.srcdoc = `<!doctype html><html lang="zh-CN">
      <head>
        <meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="connect-src 'none'; frame-src 'none'; form-action 'none'; img-src data: blob:; object-src 'none'">
        <link href="${new URL('deployment.css', base)}" rel="stylesheet">
      </head>
      <body><div id="root" class="app-frame ag-app ag-main"></div>
        <script src="${new URL('deploy-runtime.js', base)}"></script>
      </body>
    </html>`
    const dispose = () => {
      frame.remove()
      if (release === dispose) release = null
    }
    dispose.setTheme = theme => {
      frame.studio.theme = theme
      frame.style.background = theme === 'light' ? '#fafbfc' : '#15171b'
      frame.studio.updateTheme?.(theme)
    }
    dispose.setTheme(options.theme)
    release = dispose
    container.replaceChildren(frame)
    return dispose
  }
})()
