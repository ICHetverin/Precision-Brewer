#pragma once

#define LGFX_USE_V1
#include <LovyanGFX.hpp>

namespace brewer {

class Panel final : public lgfx::LGFX_Device {
public:
    Panel()
    {
        auto bus = bus_.config();
        bus.spi_host = SPI2_HOST;
        bus.spi_mode = 0;
        bus.freq_write = 8000000;
        bus.pin_sclk = 12;
        bus.pin_mosi = 11;
        bus.pin_miso = 13;
        bus.pin_dc = 14;
        bus_.config(bus);
        display_.setBus(&bus_);

        auto panel = display_.config();
        panel.pin_cs = 10;
        panel.pin_rst = 21;
        panel.pin_busy = -1;
        panel.memory_width = panel.panel_width = 240;
        panel.memory_height = panel.panel_height = 320;
        panel.readable = false;
        display_.config(panel);
        setPanel(&display_);
    }

private:
    lgfx::Bus_SPI bus_;
#ifdef USE_ST7789
    lgfx::Panel_ST7789 display_;
#else
    lgfx::Panel_ILI9341 display_;
#endif
};

}  // namespace brewer
