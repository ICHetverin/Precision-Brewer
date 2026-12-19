cmake_minimum_required(VERSION 3.24)
project(PrecisionBrewerSimulator LANGUAGES C CXX)

include(CTest)
include(FetchContent)
add_subdirectory(../firmware/core brew_core)
option(BREWER_CORE_ONLY "Build the recipe engine and its tests only" OFF)

if(BUILD_TESTING)
    add_executable(brew_core_test tests/core.cpp)
    target_link_libraries(brew_core_test PRIVATE brew_core)
    add_test(NAME brew_core COMMAND brew_core_test)
endif()
if(BREWER_CORE_ONLY)
    return()
endif()

if(APPLE)
    enable_language(OBJC OBJCXX)
endif()

set(SDL_SHARED OFF)
set(SDL_STATIC ON)
set(SDL_TEST OFF)
set(SDL_TESTS OFF)
set(SDL_INSTALL OFF)
set(JSON_BuildTests OFF)
set(JSON_Install OFF)
set(USE_TLS OFF)
set(USE_ZLIB OFF)
set(IXWEBSOCKET_INSTALL OFF)
set(LV_CONF_PATH "${CMAKE_CURRENT_SOURCE_DIR}/lv_conf.h")
set(LV_CONF_BUILD_DISABLE_THORVG_INTERNAL ON)
set(LV_CONF_BUILD_DISABLE_EXAMPLES ON)
set(LV_CONF_BUILD_DISABLE_DEMOS ON)

FetchContent_Declare(SDL2
    URL https://codeload.github.com/libsdl-org/SDL/tar.gz/refs/tags/release-2.32.10
    URL_HASH SHA256=03f9d7c191a837525c9cda6406af2f2e48be02b5e7eb03d949cc9f1e9ca41c8b)
FetchContent_Declare(lvgl
    URL https://codeload.github.com/lvgl/lvgl/tar.gz/refs/tags/v9.2.2
    URL_HASH SHA256=129b4e00e06639fa79d7e8a6cab3c1ecce2445b1a246652ccd34f22e7b17ad6f)
FetchContent_Declare(IXWebSocket
    URL https://codeload.github.com/machinezone/IXWebSocket/tar.gz/refs/tags/v11.4.6
    URL_HASH SHA256=c024334f8e45980836c67008979a884d6dcc5ef067dd2eb1fa7241f4c17ddc32)
FetchContent_Declare(nlohmann_json
    URL https://codeload.github.com/nlohmann/json/tar.gz/refs/tags/v3.11.3
    URL_HASH SHA256=0d8ef5af7f9794e3263480193c491549b2ba6cc74bb018906202ada498a79406)
FetchContent_MakeAvailable(SDL2 lvgl IXWebSocket nlohmann_json)

target_link_libraries(lvgl PRIVATE SDL2::SDL2-static)
find_package(Threads REQUIRED)
add_executable(brew_sim src/main.cpp src/stand.cpp src/server.cpp ../firmware/core/protocol.cpp src/display.cpp)
target_link_libraries(brew_sim PRIVATE brew_core lvgl::lvgl SDL2::SDL2-static
    ixwebsocket::ixwebsocket nlohmann_json::nlohmann_json Threads::Threads)
target_compile_options(brew_sim PRIVATE -Wall -Wextra -Wpedantic)

if(APPLE)
    target_sources(brew_sim PRIVATE src/bluetooth.mm)
    set_target_properties(brew_sim PROPERTIES OBJCXX_STANDARD 17 OBJCXX_STANDARD_REQUIRED YES)
    target_compile_options(brew_sim PRIVATE $<$<COMPILE_LANGUAGE:OBJCXX>:-fobjc-arc>)
    target_link_libraries(brew_sim PRIVATE "-framework CoreBluetooth" "-framework Foundation")
    target_link_options(brew_sim PRIVATE
        "LINKER:-sectcreate,__TEXT,__info_plist,${CMAKE_CURRENT_SOURCE_DIR}/Info.plist")
    set_property(TARGET brew_sim APPEND PROPERTY LINK_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/Info.plist")
endif()
