import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, shared, stub } from "herdr";
import { hide, isShown, register, show, toggle } from "../mods/deploys/dock.js";
import { StoreKey, layoutWith } from "./fixtures/store.js";

beforeEach(reset);

const SHOW = [["layout.select", { stack: "panel-body", child: "deploys" }], ["layout.show", { id: "panel" }]];
const HIDE = [["layout.hide", { id: "panel" }]];

test("the panel shows only while it is the side panel's active child and the side panel shows", () => {
  assert.equal(isShown(), false, "a layout with no side panel");
  stub.layout = () => layoutWith({}, { shown: true });
  assert.equal(isShown(), true);
  stub.layout = () => layoutWith({}, { shown: true, hidden: true });
  assert.equal(isShown(), false);
  stub.layout = () => layoutWith({});
  assert.equal(isShown(), false);
  stub.layout = () => ({ id: "root", children: [{ id: "panel" }] });
  assert.equal(isShown(), false, "a side panel with no stack");
});

test("showing selects the panel in the stack and shows the side panel, and hiding hides it", () => {
  show();
  hide();
  assert.deepEqual(recorded.ran, [...SHOW, ...HIDE]);
});

test("a toggle hides the panel while it shows, and shows it otherwise", () => {
  stub.layout = () => layoutWith({}, { shown: true });
  toggle();
  stub.layout = () => layoutWith({});
  toggle();
  assert.deepEqual(recorded.ran, [...HIDE, ...SHOW]);
});

test("the panel joins the side panels Herdr lists, once", () => {
  register();
  assert.deepEqual(shared(StoreKey.PANELS), ["files", "changes", "deploys"]);
  setShared(StoreKey.PANELS, ["changes", "notes"]);
  register();
  register();
  assert.deepEqual(shared(StoreKey.PANELS), ["changes", "notes", "deploys"]);
});
