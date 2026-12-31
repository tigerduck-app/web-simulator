import pandas as pd

df = pd.read_csv('transactions_sample.csv', parse_dates=['order_date'])
df = df[df.quantity > 0]
df['amount'] = df.quantity * df.unit_price
print(df.groupby('customer_id').amount.sum().sort_values())
