import {
  compare,
  compileGlob,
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
      case "time":
        if (parameter.type === "number") {
          const v = BigInt(parameter.value);
          const cmp = parameter.comparison;
          return (itm: UartLinePacket): boolean => compare(itm.time, cmp, v);
        }
        break;
      case "direction":
        if (parameter.type === "string") {
          const matcher = compileGlob(parameter.value.toLowerCase());
          return (itm: UartLinePacket): boolean => {
            return itm.receive ? matcher("rx") : matcher("tx");
          };
        }
        break;
      case "text":
        if (parameter.type === "string") {
          const matcher = compileGlob(parameter.value);
          return (itm: UartLinePacket): boolean => {
            return matcher(itm.payload);
          };
        }
        break;
      default:
        return (itm): boolean => false;
    }

    return (itm: UartLinePacket): boolean => false;
  },
};
