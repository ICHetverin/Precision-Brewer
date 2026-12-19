#pragma once

#include <memory>

namespace brewer {

class Stand;

class Bluetooth {
public:
    explicit Bluetooth(Stand& stand);
    ~Bluetooth();

private:
    struct Impl;
    std::unique_ptr<Impl> impl_;
};

}  // namespace brewer
