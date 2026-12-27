import { createApp } from "vue";
import "@fontsource-variable/nunito";
import "@fontsource-variable/montserrat";
import "./style.css";

// Gallery has its own entry point. Importing the game would open a room socket.
// Keep imports in separate branches so Vite preloads the CSS for the right entry.
if (location.hash === "#demo") {
  import("./demo/Showcase.vue").then(({ default: Showcase }) =>
    createApp(Showcase).mount("#app"),
  );
} else if (location.hash.split("/")[0] === "#motion") {
  import("./motion/gallery/Gallery.vue").then(({ default: Gallery }) =>
    createApp(Gallery).mount("#app"),
  );
} else {
  import("./App.vue").then(({ default: App }) => createApp(App).mount("#app"));
}
