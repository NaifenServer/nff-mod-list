import { mount } from "svelte";
import App from "./ui/components/App.svelte";

const target = document.getElementById("app");
if (!target) {
  throw new Error("Missing #app mount element");
}

mount(App, { target });
