#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
#include <vector>

extern "C" void sgemm_(const char*,const char*,const int*,const int*,const int*,const float*,
    const float*,const int*,const float*,const int*,const float*,float*,const int*);

using Floats = std::vector<float>;
constexpr std::array channels{3,32,32,64,64,128,128,3};
constexpr int radius = 7;
constexpr int tile = 96;

template<class T> void read(std::vector<T>& data) {
    std::cin.read(reinterpret_cast<char*>(data.data()), data.size()*sizeof(T));
}

struct Layer {
    int in, out;
    Floats kernel, bias;

    Layer(int inputs, int outputs) : in(inputs), out(outputs), kernel(in*9*out), bias(out) {
        Floats raw(kernel.size());
        read(raw);
        read(bias);
        for (int o=0;o<out;++o) for (int i=0;i<in;++i) for (int k=0;k<9;++k)
            kernel[(k*in+i)*out+o] = raw[(o*in+i)*9+k];
    }

    Floats apply(const Floats& src, int w, int h) const {
        const int pixels=(w-2)*(h-2), depth=in*9;
        Floats columns(pixels*depth), dst(pixels*out);
        for (int y=0;y<h-2;++y) for (int x=0;x<w-2;++x) {
            const int p=y*(w-2)+x;
            for (int row=0;row<3;++row)
                std::copy_n(src.data()+((y+row)*w+x)*in,3*in,columns.data()+p*depth+row*3*in);
        }
        const float one=1, zero=0;
        sgemm_("N","N",&out,&pixels,&depth,&one,kernel.data(),&out,columns.data(),&depth,&zero,dst.data(),&out);
        for (int p=0;p<pixels;++p) for (int i=0;i<out;++i) {
            float& v=dst[p*out+i];
            v+=bias[i];
            if (out!=3 && v<0) v*=0.1f;
        }
        return dst;
    }
};

int main(int argc, char** argv) {
    if (argc!=4) return 2;
    const int width=std::stoi(argv[1]), height=std::stoi(argv[2]), cell=std::stoi(argv[3]);
    if (width<1 || width>8192 || height<1 || height>8192 || cell<0 || cell>8192 ||
        (cell && (width%cell || height%cell))) return 2;
    std::cin.exceptions(std::ios::failbit | std::ios::badbit);
    std::vector<Layer> layers;
    for (int i=0;i<radius;++i) layers.emplace_back(channels[i],channels[i+1]);
    std::vector<unsigned char> input(width*height*4);
    read(input);
    auto output=input;
    const int cw=cell?cell:width, ch=cell?cell:height;
    for (int cy=0;cy<height;cy+=ch) for (int cx=0;cx<width;cx+=cw)
    for (int y=0;y<ch;y+=tile) for (int x=0;x<cw;x+=tile) {
        int w=std::min(tile,cw-x)+2*radius, h=std::min(tile,ch-y)+2*radius;
        Floats data(w*h*3);
        bool visible=false;
        for (int j=0;j<h;++j) for (int i=0;i<w;++i) {
            const int xx=cx+std::clamp(x+i-radius,0,cw-1);
            const int yy=cy+std::clamp(y+j-radius,0,ch-1);
            const auto* pixel=input.data()+4*(yy*width+xx);
            visible |= pixel[3]>=240;
            for (int c=0;c<3;++c) data[(j*w+i)*3+c]=pixel[c]/255.f;
        }
        if (!visible) continue;
        for (const Layer& layer:layers) {
            data=layer.apply(data,w,h);
            w-=2;
            h-=2;
        }
        for (int j=0;j<h;++j) for (int i=0;i<w;++i) {
            auto* pixel=output.data()+4*((cy+y+j)*width+cx+x+i);
            if (pixel[3]>=240) for (int c=0;c<3;++c)
                pixel[c]=static_cast<unsigned char>(std::round(std::clamp(data[(j*w+i)*3+c],0.f,1.f)*255));
        }
    }
    std::cout.write(reinterpret_cast<const char*>(output.data()),output.size());
    return std::cout?0:1;
}
