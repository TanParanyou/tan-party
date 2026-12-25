export const COLOR_MODE_KEY = "tan-party-color-mode";

/** Runs before the first paint, so a dark console never flashes white in a dark room. */
export const COLOR_MODE_SCRIPT = `try{var m=localStorage.getItem("${COLOR_MODE_KEY}");document.documentElement.dataset.mode=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){}`;
