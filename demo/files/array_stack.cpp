#include <iostream>
#include <stdexcept>

class ArrayStack {
public:
    void push(int value) {
        if (size_ == kCapacity) throw std::overflow_error("stack is full");
        items_[size_++] = value;
    }

    int pop() {
        if (size_ == 0) throw std::underflow_error("stack is empty");
        return items_[--size_];
    }

    bool empty() const { return size_ == 0; }

private:
    static constexpr int kCapacity = 16;
    int items_[kCapacity] = {};
    int size_ = 0;
};

int main() {
    ArrayStack stack;
    for (int value = 1; value <= 3; ++value) stack.push(value);
    while (!stack.empty()) std::cout << stack.pop() << '\n';
}
