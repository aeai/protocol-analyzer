import { useRef, useState } from "preact/hooks";
import { FilterSuggestion } from "./FilterSuggestion";
import {
  FilterFieldType,
  FilterModel,
  ParseError,
} from "../../sdk/filter/FilterModel";
import { AnalyzerHost } from "../../sdk/AnalyzerHost";

type FilterBarProps = {
  model: FilterModel;
  host?: AnalyzerHost;
};
const FIELD_TYPE_INFO: Record<
  FilterFieldType,
  { example: string; hint: string }
> = {
  num: {
    example: ">100",
    hint: "number — 50, hex hFF, binary b1010, SI prefix 4k, compare > < >= <=",
  },
  time: {
    example: "<100m",
    hint: "time — default ns, SI prefix 100n 100u 100m 1k (ns µs ms), compare > < >= <=",
  },
  text: {
    example: '"He*"',
    hint: 'text — "quote" for exact, wildcards * and ?',
  },
  bytes: {
    example: "hFF · [1]:hA0",
    hint: "bytes — hFF matches any byte, [i] targets a byte, mask b1010????",
  },
  list: {
    example: "42 · [0]:5",
    hint: "number list — 42 matches any, [i] targets, compare > <",
  },
};

export function FilterBar({ model, host }: FilterBarProps) {
  const [filterText, setFilterText] = useState(() => model.currentFilter);
  const [filterError, setFilterError] = useState<ParseError | null>(null);
  const [isFocused, setIsFocused] = useState(false);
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
  function isWildcardToken(filterToken: string) {
    return filterToken.trim() === "?";
  }
  function getSuggestions(filterToken: string) {
    if (isWildcardToken(filterToken)) {
      return model.filterTerms;
    }
    if (filterToken.includes(":") || filterToken.trim() === "") {
      return [];
    }

    return model.filterTerms.filter((t) => fuzzyMatch(t.name, filterToken));
  }
  const suggestions = getSuggestions(filterToken);
  // Once a value is being typed (`field:…`), surface the grammar for that field.
  function getFieldHint(token: string) {
    const colon = token.indexOf(":");
    if (colon <= 0) {
      return null;
    }
    const name = token.slice(0, colon);
    return model.filterTerms.find((t) => t.name === name) ?? null;
  }
  const fieldHint = getFieldHint(filterToken);
  function applyFilter() {
    let res = model.setFilter(filterText);
    setFilterError(res);
    host?.requestRender();
  }
  function applySuggestion(name: string) {
    const cursor = inputRef.current?.selectionStart ?? filterText.length;
    const token = getCurrentToken(filterText, cursor);
    const start = cursor - token.length;
    const insert = name + ":";
    const newText =
      filterText.slice(0, start) + insert + filterText.slice(cursor);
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
        onFocus={() => setIsFocused(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            applyFilter();
            e.currentTarget.blur();
          }
        }}
        onBlur={() => {
          setIsFocused(false);
          applyFilter();
        }}
        placeholder='Filter, e.g. protocol:uart and text:"OK"  ( ? lists all fields )'
      />
      {filterError && (
        <div className="filter-error">
          {filterError.message} (at position {filterError.position})
        </div>
      )}
      {isFocused && suggestions.length > 0 && (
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
                <FilterSuggestion
                  text={s.name}
                  filter={isWildcardToken(filterToken) ? "" : filterToken}
                />
              </span>
              <span className="filter-suggestion-meta">
                <span className="filter-suggestion-type">{s.type}</span>
                <span className="filter-suggestion-example">
                  {s.example ?? FIELD_TYPE_INFO[s.type].example}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
      {isFocused && suggestions.length === 0 && fieldHint && (
        <div className="filter-suggestions">
          <div className="filter-value-hint">
            <span className="filter-suggestion-type">{fieldHint.type}</span>
            <span className="filter-value-hint-body">
              <span className="filter-hint-text">
                {FIELD_TYPE_INFO[fieldHint.type].hint}
              </span>
              {fieldHint.example && (
                <span className="filter-suggestion-example">
                  {fieldHint.example}
                </span>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
