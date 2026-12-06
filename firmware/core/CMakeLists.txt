add_library(brew_core brew.cpp)
target_compile_features(brew_core PUBLIC cxx_std_17)
target_include_directories(brew_core PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})
