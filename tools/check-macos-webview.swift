import AppKit
import WebKit

// Load the unmodified production assets in the system web view on a disposable
// macOS runner. All diagnostics live in this test process, outside the app.
final class Diagnostics: NSObject, WKScriptMessageHandler {
    var ready = false
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let text = message.body as? String else { return }
        print("[WK] \(text.prefix(1600))")
        if text.hasPrefix("app ") { ready = true }
    }
}

let script = #"""
(() => {
  const log = (...args) => webkit.messageHandlers.probe.postMessage(args.map(v => {
    if(typeof v !== "object") return String(v)
    try { return JSON.stringify(v) } catch { return String(v) }
  }).join(" "))
  const start = performance.now()
  const stamp = () => Math.round(performance.now() - start)
  const once = new Set()
  for(const level of ["error", "warn"]) {
    const original = console[level]
    console[level] = (...a) => {
      if(!once.has(a[0]) && once.size < 20) log(level, ...a)
      once.add(a[0])
      original.apply(console,a)
    }
  }
  addEventListener("error", e => log("uncaught",e.message,e.error?.stack))
  addEventListener("unhandledrejection", e => log("unhandled",String(e.reason)))
  for(const name of ["webglcontextcreationerror","webglcontextlost","webglcontextrestored"])
    addEventListener(name,e=>log(name,e.statusMessage),true)
  const get = HTMLCanvasElement.prototype.getContext
  let draws = 0, frames = 0, firstPaint = null, active = null
  log("WebGL2 interface",typeof WebGL2RenderingContext)
  HTMLCanvasElement.prototype.getContext = function(kind,...options) {
    const gl = get.call(this,kind,...options)
    if (kind!=="webgl2" || (gl && gl === active)) return gl
    log("getContext",stamp(),!!gl)
    if(!gl) return gl
    active = gl
    const extension = gl.getExtension("WEBGL_debug_renderer_info")
    log("renderer",extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : "unknown",
      gl.getContextAttributes(),"samples",gl.getParameter(gl.MAX_SAMPLES))
    const link = gl.linkProgram
    gl.linkProgram = function(program) {
      link.call(this,program)
      if(!this.getProgramParameter(program,gl.LINK_STATUS)) {
        log("failed program",this.getProgramInfoLog(program))
        for(const s of this.getAttachedShaders(program)) log(this.getShaderInfoLog(s))
      }
    }
    for(const key of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]) {
      const draw = gl[key]
      gl[key] = function(...args) { draws++; return draw.apply(this,args) }
    }
    return gl
  }
  const raf = window.requestAnimationFrame
  window.requestAnimationFrame = fn => raf.call(window,t=>{
    const before = draws
    fn(t)
    if (draws===before || !active) return
    frames++
    if (![1,3,10,32,120].includes(frames)) return
    const gl = active, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
    const size = Math.min(w,h,120), bytes = new Uint8Array(size*size*4)
    const err = gl.getError()
    gl.readPixels((w-size)>>1,(h-size)>>1,size,size,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
    let pixels=0, sum=0
    for (let i=3;i<bytes.length;i+=4) if(bytes[i]>126){pixels++;sum+=bytes[i-2]}
    log("frame",frames,stamp(),{w,h,draws,pixels,sum,err,readError:gl.getError(),lost:gl.isContextLost()})
    if (pixels>0 && firstPaint===null) firstPaint=stamp()
  })
  for (const delay of [500,2000,7500,13000]) setTimeout(()=>{
    const view = document.querySelector(".pixel-cat")
    const c=view?.querySelector("canvas")
    log(view?"app":"loading",stamp(),{frames,draws,firstPaint,visibility:document.visibilityState,
      renderer:c?.dataset.renderer || c?.dataset.pose || "none",
      svg:!!view?.querySelector(".cat-svg"),canvas:c&&[c.width,c.height]})
  },delay)
})()
"""#

let application = NSApplication.shared
application.setActivationPolicy(.regular)
application.finishLaunching()
let options = WKWebViewConfiguration()
options.websiteDataStore = .nonPersistent()
let probe = Diagnostics()
options.userContentController.add(probe, name: "probe")
options.userContentController.addUserScript(WKUserScript(source:script, injectionTime:.atDocumentStart,
                                                       forMainFrameOnly:true))
let frame = NSRect(x:0,y:0,width:380,height:560)
let web = WKWebView(frame:frame,configuration:options)
web.setValue(false,forKey:"drawsBackground")
let window = NSWindow(contentRect:frame,styleMask:[.titled,.closable],backing:.buffered,defer:false)
window.title = "TomatoBuddy"
window.contentView = web
window.isOpaque = false
window.backgroundColor = .clear
window.center()
window.makeKeyAndOrderFront(nil)
application.activate(ignoringOtherApps:true)
web.load(URLRequest(url: URL(string:"http://127.0.0.1:59684/")!))
let deadline = Date().addingTimeInterval(16)
while Date() < deadline {
    RunLoop.current.run(until:Date().addingTimeInterval(0.2))
}
if !probe.ready { print("Timer page did not start"); exit(1) }
if CGPreflightScreenCaptureAccess() {
    let screenshot = Process()
    screenshot.executableURL = URL(fileURLWithPath:"/usr/sbin/screencapture")
    screenshot.arguments = ["-x","-o","-l",String(window.windowNumber),"webview.png"]
    try? screenshot.run()
    if screenshot.isRunning { screenshot.waitUntilExit() }
}
exit(0)
