import { Dialog as DialogPrimitive } from "bits-ui";
import Content from "../components/dialog/dialog-content.svelte";
import Description from "../components/dialog/dialog-description.svelte";
import Overlay from "../components/dialog/dialog-overlay.svelte";
import Title from "../components/dialog/dialog-title.svelte";

const Root = DialogPrimitive.Root;
const Trigger = DialogPrimitive.Trigger;
const Close = DialogPrimitive.Close;
const Portal = DialogPrimitive.Portal;

export {
  Close,
  Close as DialogClose,
  Content,
  Content as DialogContent,
  Description,
  Description as DialogDescription,
  Overlay,
  Overlay as DialogOverlay,
  Portal,
  Portal as DialogPortal,
  Root,
  Root as Dialog,
  Title,
  Title as DialogTitle,
  Trigger,
  Trigger as DialogTrigger,
};
