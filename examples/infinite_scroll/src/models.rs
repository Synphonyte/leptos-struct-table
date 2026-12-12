use leptos_struct_table::TableRow;

#[derive(TableRow, Clone)]
pub struct Item {
    pub id: usize,
    pub name: String,
    pub quantity: usize,
}

impl Item {
    pub fn from_index(index: usize) -> Self {
        Self {
            id: index + 1,
            name: format!("Item {}", index + 1),
            quantity: (index * 37) % 100,
        }
    }
}
