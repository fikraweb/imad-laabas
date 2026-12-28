const book = document.querySelector('#book-scene')
const object = document.querySelector('#book-object')
const status = document.querySelector('#book-status')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let angle = 0, lift = 0, frame, drag, destination = 0, turning = false, paused = false;
const wide=matchMedia("(min-width:851px)")

function paint() {
  object.style.transform = `translateY(${lift}%) rotateZ(${1 + lift * .40}deg) rotateX(${-3 + lift*.92}deg) rotateY(${angle + (wide.matches ? 15 : 22)}deg)`
}

function turn(target, duration = 1020) {
  turning = true; syncFloat()
  cancelAnimationFrame(frame)
  destination = target
  const start = performance.now(), from = angle, height = lift
  function draw(now) {
    const t = reduced.matches ? 1 : Math.min(1, Math.max(0, now - start) / duration)
    const remaining = 1 - (t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2)
    angle = target + (from - target) * remaining
    lift = height * remaining - (reduced.matches ? 0 : Math.sin(Math.PI*t)*3.4)
    paint()
    if (t < 1) frame = requestAnimationFrame(draw)
    else {
      turning = false; syncFloat();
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
  turn(e.type === 'pointerup' ? target : destination, fast ? 720 : 1060)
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
let inView = !('IntersectionObserver' in window)
function syncFloat(){
  const running = inView && !document.hidden && !drag && !turning && !paused && !reduced.matches && !book.matches(":focus-visible") && !document.querySelector("dialog[open]")
  book.style.setProperty('--float-state', running ? 'running' : 'paused'); book.closest('.hero-book').style.setProperty('--float-state', running ? 'running' : 'paused')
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
for(const event of ['focusin','focusout'])book.addEventListener(event,()=>requestAnimationFrame(syncFloat))
const motionToggle=document.querySelector('#motion-toggle')
motionToggle.addEventListener('click',()=>{
 paused=!paused;motionToggle.setAttribute('aria-pressed',String(paused));
 motionToggle.querySelector('span').textContent=paused?'استئناف حركة الكتاب':'إيقاف حركة الكتاب';syncFloat()
})
const dialogs=new MutationObserver(syncFloat);
document.querySelectorAll('dialog').forEach(d=>dialogs.observe(d,{attributes:true,attributeFilter:['open']}));
wide.addEventListener('change',paint);
angle = 56; lift = 8; turn(0, 1550);
reduced.addEventListener('change', syncFloat)
syncFloat()
