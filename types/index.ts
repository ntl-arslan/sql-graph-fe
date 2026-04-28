export interface Table {
  name: string;
  alias: string;
}

export interface Join {
  type: string;
  source: string;
  condition: string;
}

export interface ParseResponse {
  tables: Table[];
  joins: Join[];
}
