import {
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
