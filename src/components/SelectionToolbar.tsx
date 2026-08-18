"use client";

interface SelectionToolbarProps {
  selection: string;
  onAsk: () => void;
  onClear: () => void;
}

/** 当存在选中文字时，浮在聊天面板顶部提示并支持"以此提问" */
export default function SelectionToolbar({
  selection,
  onAsk,
  onClear,
}: SelectionToolbarProps) {
  const preview =
    selection.length > 120 ? selection.slice(0, 120) + "…" : selection;
  return (
    <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-medium text-blue-700">已选中片段</span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={onAsk}
            className="rounded bg-blue-600 px-2 py-0.5 text-white hover:bg-blue-700"
          >
            以此提问
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded px-2 py-0.5 text-blue-700 hover:bg-blue-100"
          >
            取消
          </button>
        </div>
      </div>
      <p className="text-blue-900/80">“{preview}”</p>
    </div>
  );
}
