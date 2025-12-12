import pandas as pd

df = pd.read_csv("data/download_data.csv")

df = df.iloc[1:].copy()

df = df.rename(columns={
    "T26": "RegionCode",
    "CO2 emission estimates": "Region",
    "Unnamed: 2": "Year",
    "Unnamed: 3": "Series",
    "Unnamed: 4": "Value",
    "Unnamed: 5": "Footnotes",
    "Unnamed: 6": "Source",
})

df = df[["Region", "Year", "Series", "Value"]].copy()

df["Year"] = df["Year"].astype(int)
df["Value"] = (
    df["Value"]
    .astype(str)
    .str.replace(",", "", regex=False)
    .astype(float)
)

df.to_csv("data/data_clean_mapped_filtered.csv", index=False)

