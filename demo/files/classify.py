import csv

PROMPT = 'Classify the review as positive, negative or mixed.'

with open('reviews.csv') as f:
    for row in csv.DictReader(f):
        print(row['id'], row['text'])
