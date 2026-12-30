import AppKit
import WebKit

// Load the unmodified production assets in the system web view on a disposable
// macOS runner. All diagnostics live in this test process, outside the app.
final class Diagnostics: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    var ready = false
    var painted = false
    var loaded = false
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        print("[WK] Navigation finished")
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        print("[WK] Provisional navigation failed: \(error)")
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        print("[WK] Navigation failed: \(error)")
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loaded = false
        print("[WK] Web content process terminated")
    }
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let text = message.body as? String else { return }
        print("[WK] \(text.prefix(1600))")
        if text.hasPrefix("app ") { ready = true }
        if text.hasPrefix("paint ") { painted = true }
    }
}

let script = #"""
(() => {
  const log = (...args) => webkit.messageHandlers.probe.postMessage(args.map(v => {
    if(typeof v !== "object") return String(v)
    try { return JSON.stringify(v) } catch { return String(v) }
  }).join(" "))
  const start = performance.now()
  log("Document started",document.visibilityState)
  document.addEventListener("visibilitychange",()=>log("Visibility",document.visibilityState))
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
  const put = CanvasRenderingContext2D.prototype.putImageData
  CanvasRenderingContext2D.prototype.putImageData = function(image,...args) {
    put.call(this,image,...args)
    if (!this.canvas.classList.contains("cat-model") || firstPaint!==null) return
    const pixels = image.data
    let ink=0
    for(let k=0;k<pixels.length;k+=16) if(pixels[k+3]>180 && pixels[k]>30) ink++
    if (ink>image.width*image.height*.012) {
      firstPaint=stamp()
      log("paint cpu",firstPaint,"ms, samples",ink)
    }
  }
  log("WebGL2 interface",typeof WebGL2RenderingContext)
  HTMLCanvasElement.prototype.getContext = function(kind,...options) {
    const gl = get.call(this,kind,...options)
    if (kind!=="webgl2" || (gl && gl === active)) return gl
    log("getContext",stamp(),!!gl)
    if(!gl || gl.isContextLost() || !gl.getContextAttributes()) return gl
    active = gl
    // With reduced motion, the only WebGL draw may happen synchronously
    // before the first animation frame. Observe the app's own pixel check.
    const read = gl.readPixels
    gl.readPixels = function(...args) {
      const result = read.apply(this,args)
      const [,,w,h,format,type,pixels] = args
      if (firstPaint===null && this.canvas.closest('.pixel-cat') &&
          format===this.RGBA && type===this.UNSIGNED_BYTE && pixels instanceof Uint8Array) {
        let ink=0
        for (let i=0;i<w*h*4;i+=4) if (pixels[i+3]>144 && pixels[i]>21) ink++
        if (ink>Math.max(64,w*h*.018)) {
          firstPaint=stamp()
          log("paint webgl2",firstPaint,"ms, samples",ink)
        }
      }
      return result
    }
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
    if (pixels>64 && firstPaint===null) {
      firstPaint=stamp()
      log("paint webgl2",firstPaint,"ms, samples",pixels)
    }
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
web.navigationDelegate = probe
web.setValue(false,forKey:"drawsBackground")
let window = NSWindow(contentRect:frame,styleMask:[.titled,.closable],backing:.buffered,defer:false)
window.title = "TomatoBuddy"
window.contentView = web
window.isOpaque = false
window.backgroundColor = .clear
window.center()
window.makeKeyAndOrderFront(nil)
application.activate(ignoringOtherApps:true)
let request = URLRequest(url: URL(string:"http://127.0.0.1:59684/")!)
for attempt in 1...2 {
    print("[WK] Loading the local production page, attempt \(attempt)")
    web.load(request)
    let deadline = Date().addingTimeInterval(25)
    while Date() < deadline {
        RunLoop.current.run(until: Date().addingTimeInterval(0.2))
        if probe.ready && probe.painted { break }
    }
    // Only a failed navigation is retryable. A loaded but empty screen
    // always fails rather than dropping the first paint check.
    if probe.loaded || probe.ready || probe.painted { break }
    web.stopLoading()
}
if !probe.ready { print("Timer page did not start"); exit(1) }
if !probe.painted { print("No visible WebGL or CPU frame was produced"); exit(1) }
// Ask WebKit itself for this page. The separate application launch check
// verifies the user-facing view via WindowServer, even when this succeeds.
print("[WK] active=\(application.isActive), visible=\(window.occlusionState.contains(.visible))")
if ProcessInfo.processInfo.environment["GITHUB_ACTIONS"] == "true" {
    let config = WKSnapshotConfiguration()
    config.afterScreenUpdates = false
    var finished = false
    web.takeSnapshot(with: config) { image, error in
        defer { finished = true }
        guard let tiff = image?.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
              let png = bitmap.representation(using: .png, properties: [:]) else {
            print("[WK] No WebKit snapshot: \(error?.localizedDescription ?? "no data")")
            return
        }
        do {
            try png.write(to: URL(fileURLWithPath: "webview.png"), options: .atomic)
            print("[WK] Saved WebKit snapshot \(bitmap.pixelsWide)x\(bitmap.pixelsHigh)")
        } catch { print("[WK] Could not save the WebKit snapshot") }
    }
    let limit = Date().addingTimeInterval(6)
    while !finished && Date() < limit {
        RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
}
print("PASS: production assets produced a first frame in WKWebView")
exit(0)
