import { useRef, useState } from "preact/hooks";
import { FilterSuggestion } from "./FilterSuggestion";
import { FilterModel, ParseError } from "../../sdk/filter/FilterModel";

type FilterBarProps = {
  model: FilterModel;
};

export function FilterBar({ model }: FilterBarProps) {
  const [filterText, setFilterText] = useState(() => model.currentFilter);
  const [filterError, setFilterError] = useState<ParseError | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  function getCurrentToken(text: string, cursor: number): string {
    const left = text.slice(0, cursor);
    const parts = left.split(/\s+/);
    return parts[parts.length - 1] ?? "";
  }
  function fuzzyMatch(text: string, filter: string) {
    const a = text.toLowerCase();
    const b = filter.toLowerCase();
    let bi: number = 0;
    for (let index = 0; index < a.length; index++) {
      if (a[index] === b[bi]) {
        bi++;
        if (bi === b.length) {
          return true;
        }
      } else if (index + b.length - bi >= a.length) {
        return false;
      }
    }
    return false;
  }
  const filterToken = getCurrentToken(
    filterText,
    inputRef.current?.selectionStart,
  );
  function getSuggestions(filterToken: string) {
    if (filterToken.includes(":") || filterToken.trim() === "") {
      return [];
    }

    return model.filterTerms.filter((t) => fuzzyMatch(t.name, filterToken));
  }
  const suggestions = getSuggestions(filterToken);
  function applyFilter() {
    let res = model.setFilter(filterText);
    setFilterError(res);
  }
  function applySuggestion(name: string) {
    const cursor = inputRef.current?.selectionStart ?? filterText.length;
    const token = getCurrentToken(filterText, cursor);
    const start = cursor - token.length;
    const insert = name + ":";
    const newText = filterText.slice(0, start) + insert + filterText.slice(cursor);
    const newCursor = start + insert.length;
    setFilterText(newText);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (input) {
        input.focus();
        input.setSelectionRange(newCursor, newCursor);
      }
    });
  }
  return (
    <div className="filter-bar">
      <input
        ref={inputRef}
        className={`filter-input mono ${filterError ? "error" : ""}`}
        value={filterText}
        onInput={(e) => setFilterText(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            applyFilter();
            e.currentTarget.blur();
          }
        }}
        onBlur={applyFilter}
        placeholder='Filter, e.g. protocol:uart and text:"OK"'
      />
      {filterError && (
        <div className="filter-error">
          {filterError.message} (at position {filterError.position})
        </div>
      )}
      {suggestions.length > 0 && (
        <div className="filter-suggestions">
          {suggestions.map((s) => (
            <button
              key={s.name}
              className="filter-suggestion"
              onMouseDown={(e) => {
                e.preventDefault();
                applySuggestion(s.name);
              }}
            >
              <span className="filter-suggestion-name">
                <FilterSuggestion text={s.name} filter={filterToken} />
              </span>
              <span className="filter-suggestion-kind">{s.kind}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
