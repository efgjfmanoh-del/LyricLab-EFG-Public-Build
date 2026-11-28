package com.lyriclab.efg;
import java.io.IOException;
public final class UpdateRangeTest {
    private static void eq(long a,long b){if(a!=b)throw new AssertionError(a+" != "+b);}
    private static void bad(int s,String r,long o,long n)throws Exception{try{UpdateRange.start(s,r,o,n);throw new AssertionError("Resposta inválida aceita");}catch(IOException expected){}}
    public static void main(String[] args)throws Exception{
        eq(UpdateRange.start(200,null,0,100),0);eq(UpdateRange.start(200,null,50,100),0);eq(UpdateRange.start(206,"bytes 50-99/100",50,100),50);
        bad(206,"bytes 49-99/100",50,100);bad(206,"bytes 50-99/101",50,100);bad(206,"bytes 50-98/100",50,100);bad(206,null,50,100);bad(206,"bytes 0-99/100",0,100);bad(416,null,50,100);bad(200,null,100,100);bad(200,null,-1,100);
        System.out.println("OK: Range, reinício seguro, limites e rejeição de respostas inconsistentes.");
    }
}
