#include <algorithm>

struct Node {
    int key;
    int height = 1;
    Node* left = nullptr;
    Node* right = nullptr;
};

int height(const Node* node) { return node ? node->height : 0; }

Node* insert(Node* root, int key) {
    // TODO: insert the key, then rebalance
    return root;
}

Node* remove(Node* root, int key) {
    // TODO: remove the key, then rebalance
    return root;
}
