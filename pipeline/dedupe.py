"""Guard against counting a sale twice when a daily_sales file was opened and saved again in Excel (Nami, 28 Dec 2026).
Such a file loses leading zeros / digits of long numbers (SALE_CODE, SERIAL, ORDER_ID ...), so the hashed key of the same sale changes
and the row looks new (happened 15 Dec 2026 20:14 and 16 Dec 2026 21:01: 15-16 Dec were counted twice in Prepay, Vivo and Tecno).
A sale is therefore also matched on bill time (to the second) + shop + product + status: rows with a new key are only added while the file
holds more of them than the state already has. All lines of a bill arrive in the same file, so real sales are not lost.
"""
import pandas as pd

FMT = '%m/%d/%Y %I:%M:%S %p'

def _code(s): return s.fillna('').astype(str).str.strip().str.replace(r'\.0$', '', regex=True).str.lstrip('0')

def sale_id(df):
    t = pd.to_datetime(df.BILL_DATE, format=FMT, errors='coerce').dt.strftime('%Y-%m-%d %H:%M:%S').fillna(df.BILL_DATE.fillna('').astype(str))
    return t + '|' + _code(df.SHOP_CODE) + '|' + _code(df.PRODUCT_CODE) + '|' + df.ORDER_STATUS.fillna('').astype(str).str.strip()

def new_rows(new, old, label=''):
    """rows of `new` (one file, unique keys) to add to `old` (the state)"""
    if old is None or not len(old): return new
    add = new[~new.key.isin(set(old.key))]
    if not len(add): return add
    room = sale_id(new).value_counts().sub(sale_id(old).value_counts(), fill_value=0).clip(lower=0)
    i = sale_id(add); keep = add.groupby(i).cumcount() < i.map(room).fillna(0)
    if (~keep).any(): print(f'{label}: {int((~keep).sum()):,} rows already in the state under another key (file saved again in Excel?) - not counted twice')
    return add[keep]
