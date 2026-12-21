import { CustomEditor, type ExtensionAPI, type ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { matchesKey, type AutocompleteProvider, type EditorComponent } from "@earendil-works/pi-tui";
import { skills } from "./mentions.ts";

type Commands = ExtensionAPI["getCommands"];
type EditorFactory = NonNullable<Parameters<ExtensionUIContext["setEditorComponent"]>[0]>;

function token(lines: string[], line: number, col: number) {
  return lines[line].slice(0, col).match(/(?:^|[\s(])(\/(?:skill:)?[a-z0-9-]*)$/)?.[1];
}

export function completion(current: AutocompleteProvider, commands: Commands): AutocompleteProvider {
  return {
    triggerCharacters: current.triggerCharacters,

    async getSuggestions(lines, line, col, options) {
      const prefix = token(lines, line, col);
      const fallback = () => current.getSuggestions(lines, line, col, options);
      if (!prefix) return fallback();

      const explicit = prefix.startsWith("/skill:");
      if (line === 0 && prefix.length === col) {
        // Keep Pi's command ranking and leave collisions accessible via /skill:name.
        const menu = await fallback();
        if (!menu || explicit) return menu;
        const reserved = new Set(menu.items.map(item => item.value));
        const items = menu.items.map(item => {
          if (!item.value.startsWith("skill:")) return item;
          const name = item.value.slice("skill:".length);
          return reserved.has(name) ? item : { ...item, label: "/" + name, value: name };
        });
        return { ...menu, items };
      }

      const start = explicit ? "/skill:" : "/";
      const items = [];
      for (const [name, skill] of skills(commands())) {
        const value = start + name;
        if (value.startsWith(prefix)) items.push({ value, label: value, description: skill.description, mention: true });
      }
      return items.length ? { prefix, items } : fallback();
    },

    applyCompletion(lines, line, col, item, prefix) {
      if (!("mention" in item)) return current.applyCompletion(lines, line, col, item, prefix);
      const result = [...lines];
      const before = lines[line].slice(0, col - prefix.length);
      const after = lines[line].slice(col).replace(/^[a-z0-9-]+/, "");
      const inserted = before + item.value + (after ? "" : " ");
      result[line] = inserted + after;
      return { lines: result, cursorLine: line, cursorCol: inserted.length };
    },

    shouldTriggerFileCompletion(lines, line, col) {
      return !!token(lines, line, col) || (current.shouldTriggerFileCompletion?.(lines, line, col) ?? true);
    },
  };
}

// Pi excludes "/" from custom triggers. Keep access to editor internals here.
// Explicit Tab still reaches the provider on editors without this method.
type InlineEditor = EditorComponent & {
  getLines?: () => string[];
  getCursor?: () => { line: number; col: number };
  isShowingAutocomplete?: () => boolean;
  tryTriggerAutocomplete?: () => void;
};

const wrapped = new WeakSet<EditorFactory>();

export function installCompletion(ui: ExtensionUIContext, commands: Commands) {
  ui.addAutocompleteProvider(current => completion(current, commands));
  const base = ui.getEditorComponent();
  if (base && wrapped.has(base)) return;
  const factory: EditorFactory = (tui, theme, keys) => {
    const editor: EditorComponent = base ? base(tui, theme, keys) : new CustomEditor(tui, theme, keys);
    return triggerInline(editor, commands);
  };
  wrapped.add(factory);
  ui.setEditorComponent(factory);
}

function triggerInline(editor: InlineEditor, commands: Commands) {
  const handle = editor.handleInput.bind(editor);
  editor.handleInput = data => {
    handle(data);
    if (!editor.tryTriggerAutocomplete || !editor.getLines || !editor.getCursor || editor.isShowingAutocomplete?.()) return;
    const paste = data.endsWith("\x1b[201~");
    if (!paste && !/^[a-z0-9/:-]$/.test(data) && !matchesKey(data, "backspace")) return;
    const { line, col } = editor.getCursor();
    const prefix = token(editor.getLines(), line, col);
    if (!prefix || (!paste && line === 0 && prefix.length === col)) return;
    if (paste) {
      // A menu on a complete pasted prompt would consume Enter.
      const names = skills(commands());
      const part = prefix.replace(/^\/(?:skill:)?/, "");
      if (names.has(part) || ![...names.keys()].some(name => name.startsWith(part))) return;
    }
    editor.tryTriggerAutocomplete();
  };
  return editor;
}
