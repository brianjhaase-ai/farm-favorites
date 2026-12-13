/** A tiny "something changed" signal, so saving a recipe can ask for a sync without the database knowing about the network. */
type Listener = () => void;
const edits = new Set<Listener>();
const syncs = new Set<Listener>();
const sub = (set: Set<Listener>, cb: Listener) => { set.add(cb); return () => { set.delete(cb); }; };

export const onLocalEdit = (cb: Listener) => sub(edits, cb);
export const notifyLocalEdit = () => edits.forEach((f) => f());
/** Fired after a sync brought something new, so screens can reload. */
export const onSynced = (cb: Listener) => sub(syncs, cb);
export const notifySynced = () => syncs.forEach((f) => f());
