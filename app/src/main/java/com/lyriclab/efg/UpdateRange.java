package com.lyriclab.efg;
import java.io.IOException;
/** Validate a response before appending bytes to a partial APK. */
final class UpdateRange {
    static long start(int status,String range,long offset,long expected)throws IOException {
        if(expected<=0||offset<0||offset>=expected)throw new IOException("Tamanho parcial inválido");
        if(status==200)return 0; // server ignored Range; safely restart
        if(status==206&&offset>0&&("bytes "+offset+"-"+(expected-1)+"/"+expected).equals(range))return offset;
        throw new IOException("Content-Range inválido");
    }
}
