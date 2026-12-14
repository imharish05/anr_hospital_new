import { useEffect, useRef } from 'react';

const PolicySettingsEditor = ({ title, subtitle, value, onChange }) => {
  const data = value || {};
  const richEditorRef = useRef(null);

  // Sync external value changes (initial API load, tab mount) without clobbering cursor while typing.
  useEffect(() => {
    const el = richEditorRef.current;
    if (!el) return;
    const incoming = data.content || '';
    if (document.activeElement !== el && el.innerHTML !== incoming) {
      el.innerHTML = incoming;
    }
  }, [data.content]);

  const updateField = (field, val) => onChange({ ...data, [field]: val });

  const applyRichTextCommand = (command, commandValue = null) => {
    richEditorRef.current?.focus();
    if (command === 'formatBlock' && commandValue === 'P') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount) {
        let node = selection.getRangeAt(0).startContainer;
        if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
        let cursor = node;
        while (cursor && cursor !== richEditorRef.current) {
          if (cursor.tagName === 'UL') {
            document.execCommand('insertUnorderedList');
            break;
          }
          if (cursor.tagName === 'OL') {
            document.execCommand('insertOrderedList');
            break;
          }
          cursor = cursor.parentNode;
        }
      }
    }
    document.execCommand(command, false, commandValue);
    if (richEditorRef.current) {
      updateField('content', richEditorRef.current.innerHTML);
    }
  };

  const handleEditorKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    let node = selection.getRangeAt(0).startContainer;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentNode;
    let li = null;
    let cursor = node;
    while (cursor && cursor !== richEditorRef.current) {
      if (cursor.tagName === 'LI') {
        li = cursor;
        break;
      }
      cursor = cursor.parentNode;
    }
    if (li && li.textContent.trim() === '') {
      e.preventDefault();
      const parentList = li.parentNode;
      const listParent = parentList?.parentNode;
      parentList.removeChild(li);
      if (parentList && parentList.children.length === 0) {
        listParent?.removeChild(parentList);
      }
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      if (listParent && richEditorRef.current.contains(listParent)) {
        const refNode = parentList.parentNode ? parentList.nextSibling : null;
        richEditorRef.current.insertBefore(p, refNode);
      } else {
        richEditorRef.current.appendChild(p);
      }
      const range = document.createRange();
      range.setStart(p, 0);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      if (richEditorRef.current) {
        updateField('content', richEditorRef.current.innerHTML);
      }
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-brand-light shadow-sm p-6 space-y-5">
      <div className="border-b border-brand-light pb-3">
        <h3 className="text-base font-semibold text-brand-text">{title}</h3>
        {subtitle && <p className="text-xs text-brand-grey mt-0.5">{subtitle}</p>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-brand-grey mb-1.5">Page Title</label>
          <input
            type="text"
            value={data.title || ''}
            onChange={(e) => updateField('title', e.target.value)}
            className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
            placeholder="Shipping & Delivery Policy"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-brand-grey mb-1.5">
            Effective / Updated Line <span className="font-normal text-neutral-400">(optional)</span>
          </label>
          <input
            type="text"
            value={data.effectiveLine || ''}
            onChange={(e) => updateField('effectiveLine', e.target.value)}
            className="w-full border border-brand-light px-3.5 py-2.5 rounded-lg text-sm focus:outline-none focus:border-[#1a175a]"
            placeholder="Effective Date: January 1, 2026"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-brand-grey mb-1.5">Policy Content</label>
        <div className="border border-brand-light rounded-lg bg-white overflow-hidden">
          <div className="flex flex-wrap items-center gap-1.5 p-2 bg-neutral-50 border-b border-brand-light text-xs font-semibold text-neutral-700">
            <button
              type="button"
              title="Heading 1"
              onClick={() => applyRichTextCommand('formatBlock', 'H1')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-extrabold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              H1
            </button>
            <button
              type="button"
              title="Heading 2"
              onClick={() => applyRichTextCommand('formatBlock', 'H2')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-bold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              H2
            </button>
            <button
              type="button"
              title="Heading 3"
              onClick={() => applyRichTextCommand('formatBlock', 'H3')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-semibold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              H3
            </button>
            <span className="w-px h-4 bg-neutral-300 mx-0.5" />
            <button
              type="button"
              title="Bold"
              onClick={() => applyRichTextCommand('bold')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] font-bold hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              B
            </button>
            <button
              type="button"
              title="Italic"
              onClick={() => applyRichTextCommand('italic')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] italic hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              I
            </button>
            <span className="w-px h-4 bg-neutral-300 mx-0.5" />
            <button
              type="button"
              title="Bullet List"
              onClick={() => applyRichTextCommand('insertUnorderedList')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              • List
            </button>
            <button
              type="button"
              title="Numbered List"
              onClick={() => applyRichTextCommand('insertOrderedList')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded hover:bg-[#1a175a] hover:text-white hover:border-[#1a175a] transition-colors"
            >
              1. List
            </button>
            <span className="w-px h-4 bg-neutral-300 mx-0.5" />
            <button
              type="button"
              title="Normal Paragraph"
              onClick={() => applyRichTextCommand('formatBlock', 'P')}
              className="px-2.5 py-1 bg-white border border-neutral-300 rounded text-[11px] hover:bg-neutral-200 transition-colors"
            >
              ¶ Normal
            </button>
          </div>

          <div
            ref={richEditorRef}
            contentEditable
            suppressContentEditableWarning
            onKeyDown={handleEditorKeyDown}
            onInput={() => {
              if (richEditorRef.current) {
                updateField('content', richEditorRef.current.innerHTML);
              }
            }}
            data-placeholder="Write your policy content here..."
            className="w-full p-4 text-sm focus:outline-none min-h-[320px] font-sans rich-editor-area [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-slate-900 [&_h1]:mt-4 [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[#1a175a] [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-slate-900 [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1 [&_ol]:mb-3 [&_a]:text-[#1D4ED8] [&_a]:underline"
            style={{ lineHeight: '1.65' }}
          />
        </div>
        <p className="text-[11px] text-neutral-400 mt-1.5">
          Use the toolbar to add headings, bold/italic emphasis, and bullet or numbered lists.
        </p>
      </div>
    </div>
  );
};

export default PolicySettingsEditor;
