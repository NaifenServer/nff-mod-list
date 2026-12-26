import { Select as SelectPrimitive } from "bits-ui";
import Content from "../components/select/select-content.svelte";
import GroupHeading from "../components/select/select-group-heading.svelte";
import Item from "../components/select/select-item.svelte";
import Separator from "../components/select/select-separator.svelte";
import Trigger from "../components/select/select-trigger.svelte";

const Root = SelectPrimitive.Root;
const Group = SelectPrimitive.Group;
const Portal = SelectPrimitive.Portal;

export {
  Content,
  Content as SelectContent,
  Group,
  Group as SelectGroup,
  GroupHeading,
  GroupHeading as SelectGroupHeading,
  Item,
  Item as SelectItem,
  Portal,
  Portal as SelectPortal,
  Root,
  Root as Select,
  Separator,
  Separator as SelectSeparator,
  Trigger,
  Trigger as SelectTrigger,
};
