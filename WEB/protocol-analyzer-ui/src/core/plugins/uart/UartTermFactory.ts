import {
  globTerm,
  numberArrayTerm,
  numericTerm,
  StringToken,
  TermFactory,
  ValueExpression,
} from "../../../sdk/filter/FilterModel";
import { UartLinePacket } from "./UartData";

export const UartTermFactory: TermFactory<UartLinePacket> = {
  createTerm: function (
    category: StringToken,
    parameter: ValueExpression,
  ): (T: UartLinePacket) => boolean {
    switch (category.value) {
      case "idx":
        return numericTerm<UartLinePacket>(parameter, (itm) => itm.idx);
      case "time":
        return numericTerm<UartLinePacket>(parameter, (itm) => itm.time, -9);
      case "indexList":
        return numberArrayTerm<UartLinePacket>(
          parameter,
          (itm) => itm.indexList,
        );
      case "direction":
        return globTerm<UartLinePacket>(
          parameter,
          (itm) => (itm.receive ? "rx" : "tx"),
          { caseInsensitive: true },
        );
      case "text":
        return globTerm<UartLinePacket>(parameter, (itm) => itm.payload);
      default:
        return (): boolean => false;
    }
  },
};
