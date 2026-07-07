type FilterSuggestionProps = {
  text: string;
  filter: string;
};
type PartialSuggestion = {
  text: string;
  strong: boolean;
};
export function FilterSuggestion({ text, filter }: FilterSuggestionProps) {
  if (filter.trim() === "") {
    return <>{text}</>;
  }
  function fuzzySelect(text: string, filter: string): PartialSuggestion[] {
    const a = text.toLowerCase();
    const b = filter.toLowerCase();
    let bi: number = 0;
    let current: string = "";
    let strong: boolean = false;
    const res: PartialSuggestion[] = [];
    for (let index = 0; index < a.length; index++) {
      if (a[index] === b[bi]) {
        bi++;
        if (!strong && current != "") {
          res.push({ text: current, strong: false });
          current = "";
        }
        strong = true;
        current = current + a[index];
        if (bi === b.length) {
          res.push({ text: current, strong: true });
          res.push({ text: a.slice(index + 1), strong: false });

          return res;
        }
      } else if (strong && current != "") {
        res.push({ text: current, strong: true });
        current = a[index];
        strong = false;
      } else {
        current = current + a[index];
        strong = false;
      }
    }
    return res;
  }

  const fuzzyMap = fuzzySelect(text, filter);
  return (
    <>
      {fuzzyMap.map((itm, index) =>
        itm.strong ? (
          <strong key={index}>{itm.text}</strong>
        ) : (
          <span key={index}>{itm.text}</span>
        ),
      )}
    </>
  );
}
