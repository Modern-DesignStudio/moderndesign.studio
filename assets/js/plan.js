/* ==========================================================================
   Modern Design Studio — from photo to floor plan

   <div data-plan-track>            the whole section; its length sets the pace
     <div data-plan="assets/images/lyre/plan/">  the panel that stays in view: a photo and a canvas

   As the text beside it scrolls by, the street photo turns into a drawn model, the roof and
   upper floor lift away, and the view ends straight above both floors. Scrolling back up runs
   it in reverse. The 3D files (assets/js/plan/) only download once a visitor starts scrolling.
   Visitors who prefer reduced motion, save data or can't run it keep the photo.
   ========================================================================== */

(() => {
  const stage = document.querySelector("[data-plan]");
  const lite = window.matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData);
  if (!stage || lite || !window.WebGL2RenderingContext) return;

  const base = new URL("plan/scene.js", document.currentScript.src).href;
  const load = () => {
    window.removeEventListener("scroll", load);
    import(base).then((scene) => scene.start(stage)).catch((error) => console.warn("Plan:", error));
  };
  if (window.scrollY > 0) load();
  else window.addEventListener("scroll", load, { passive: true, once: true });
})();
