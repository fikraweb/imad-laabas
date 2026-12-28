const book = document.querySelector('#book-scene')
const object = document.querySelector('#book-object')
const status = document.querySelector('#book-status')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let angle = 0, lift = 0, frame, drag, destination = 0

function paint() {
  object.style.transform = `translateY(${lift}%) rotateZ(${1 + lift * .40}deg) rotateX(${-3 + lift*.92}deg) rotateY(${angle + 24}deg)`
}

function turn(target, duration = 460) {
  cancelAnimationFrame(frame)
  destination = target
  const start = performance.now(), from = angle, height = lift
  function draw(now) {
    const t = reduced.matches ? 1 : Math.min(1, Math.max(0, now - start) / duration)
    const remaining = (1 - t) ** 3
    angle = target + (from - target) * remaining
    lift = height * remaining
    paint()
    if (t < 1) frame = requestAnimationFrame(draw)
    else {
      const reverse = target % 360 !== 0
      book.setAttribute('aria-pressed', String(reverse))
      status.textContent = reverse ? 'الغلاف الخلفي' : 'الغلاف الأمامي'
    }
  }
  draw(start)
}

book.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || drag) return
  cancelAnimationFrame(frame)
  book.setPointerCapture(e.pointerId)
  drag = {id:e.pointerId, x:e.clientX, start:angle, time:e.timeStamp, scale:180/book.offsetWidth}
})
book.addEventListener('pointermove', e => {
  if (drag?.id !== e.pointerId) return
  const dx = e.clientX - drag.x
  if (Math.abs(dx) > 5) drag.moved = true
  if (!drag.moved) return
  angle = drag.start + Math.max(-180, Math.min(180, dx * drag.scale))
  if (!reduced.matches) paint()
})
function release(e) {
  if (drag?.id !== e.pointerId) return
  const delta = angle - drag.start
  const base = Math.round(drag.start / 180) * 180
  const fast = Math.abs(delta) > 14 && Math.abs(delta) / Math.max(1, e.timeStamp - drag.time) > .32
  const target = !drag.moved ? base + 180 : (fast || Math.abs(delta) > 35) ?
    base + Math.sign(delta)*180 : Math.round(angle/180)*180
  drag = null
  turn(e.type === 'pointerup' ? target : destination, fast ? 320 : 460)
}
for (const type of ['pointerup','pointercancel','lostpointercapture']) book.addEventListener(type, release)
book.addEventListener('click', e => {
  if (!e.detail && !drag) turn(destination + 180)
})
book.addEventListener('keydown', e => {
  if (!['Enter',' ','ArrowLeft','ArrowRight'].includes(e.key)) return
  e.preventDefault()
  if (!drag && !e.repeat) turn(destination + (e.key === 'ArrowLeft' ? -180 : 180))
})
reduced.addEventListener('change', () => { if (!drag) turn(destination) })
angle = 49
lift = 9
turn(0, 1380)

let inView = !('IntersectionObserver' in window)
function syncFloat(){
  const running = inView && !document.hidden && !drag && !reduced.matches
  book.style.setProperty('--float-state', running ? 'running' : 'paused')
}
if (!inView) {
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    syncFloat()
  })
  visibility.observe(book)
}
for (const event of ['pointerdown','pointerup','pointercancel','lostpointercapture']) book.addEventListener(event, syncFloat)
document.addEventListener('visibilitychange', syncFloat)
reduced.addEventListener('change', syncFloat)
syncFloat()
