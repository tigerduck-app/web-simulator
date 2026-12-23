#include <iostream>

struct Node {
    int value;
    Node* next;
};

void pushFront(Node*& head, int value) {
    head = new Node{value, head};
}

void print(const Node* head) {
    for (const Node* node = head; node != nullptr; node = node->next) {
        std::cout << node->value << ' ';
    }
    std::cout << '\n';
}

int main() {
    Node* head = nullptr;
    for (int value : {3, 1, 4, 1, 5}) {
        pushFront(head, value);
    }
    print(head);
    while (head != nullptr) {
        Node* next = head->next;
        delete head;
        head = next;
    }
}
