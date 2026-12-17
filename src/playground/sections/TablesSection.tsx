import { tableMeta } from "@/registry/ui/table";
import { dataTableMeta } from "@/registry/ui/data-table";
import { SectionHeader } from "./SectionHeader";
import { TablePrimitivesDemo } from "./tables/TablePrimitivesDemo";
import { UsersTableDemo } from "./tables/UsersTableDemo";
import { PowerTableDemo } from "./tables/PowerTableDemo";
import { InfiniteTableDemo, VirtualTableDemo } from "./tables/VirtualTablesDemo";
import { CardsDemo } from "./tables/CardsDemo";

export function TablesSection() {
  return (
    <section id="tables" aria-labelledby="tables-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="tables-title"
        title="Tables"
        description={`${tableMeta.description} ${dataTableMeta.description}`}
        count={tableMeta.variants.length + dataTableMeta.variants.length}
      />
      <TablePrimitivesDemo />
      <UsersTableDemo />
      <PowerTableDemo />
      <VirtualTableDemo />
      <InfiniteTableDemo />
      <CardsDemo />
    </section>
  );
}
