package br.org.moriah.biblia;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.DialogInterface;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.content.ContentValues;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import java.io.*;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;

public class MainActivity extends Activity {
    private static final int GOLD=Color.rgb(180,126,10);
    private static final int GOLD_DARK=Color.rgb(118,77,8);
    private static final int CHARCOAL=Color.rgb(24,29,39);
    private static final int PALE=Color.rgb(249,249,247);
    private static final int BORDER=Color.rgb(221,223,225);
    private static final int LIGHT=Color.rgb(244,244,242);
    private static final int GRAY=Color.rgb(102,107,116);
    private SQLiteDatabase db;
    private SharedPreferences pref;
    private int bookId=1, chapter=1, verse=1, testament=0, fontSize=49;
    private String screen="picker";
    private EditText searchInput;
    private int bookY=0, chapterY=0, verseY=0;

    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        pref=getSharedPreferences("biblia_offline_settings",0);
        fontSize=pref.getInt("fontSize",49);
        bookId=pref.getInt("lastBook",1);chapter=pref.getInt("lastChapter",1);verse=pref.getInt("lastVerse",1);
        if(bookId<1||bookId>66){bookId=1;chapter=1;verse=1;}
        testament=bookId<=39?0:1;
        try{openBible();showPicker();}catch(Exception e){
            TextView error=new TextView(this);error.setText("Falha ao abrir a Bíblia offline:\n"+e.toString());
            error.setTextSize(21);error.setPadding(20,20,20,20);setContentView(error);
        }
    }
    private void openBible()throws Exception{
        File f=getDatabasePath("biblia.sqlite");
        if(!f.exists()){
            f.getParentFile().mkdirs();
            InputStream in=getAssets().open("biblia.sqlite");
            FileOutputStream out=new FileOutputStream(f);
            byte[] buffer=new byte[65536];int n;
            while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
            out.flush();out.close();in.close();
        }
        db=SQLiteDatabase.openDatabase(f.getAbsolutePath(),null,SQLiteDatabase.OPEN_READWRITE);
        Cursor c=db.rawQuery("SELECT COUNT(*) FROM books",null);
        if(!c.moveToFirst()||c.getInt(0)!=66)throw new Exception("A base não contém os 66 livros.");
        c.close();
    }
    private int dp(float v){return (int)(getResources().getDisplayMetrics().density*v+0.5f);}
    private GradientDrawable shape(int bg,int stroke,int rad){
        GradientDrawable d=new GradientDrawable();d.setColor(bg);
        d.setCornerRadius(dp(rad)); if(stroke!=0)d.setStroke(dp(1),stroke);
        return d;
    }
    private LinearLayout vertical(){LinearLayout v=new LinearLayout(this);v.setOrientation(1);return v;}
    private LinearLayout horizontal(){LinearLayout v=new LinearLayout(this);v.setOrientation(0);v.setGravity(Gravity.CENTER_VERTICAL);return v;}
    private TextView text(String s,int size,int color,boolean bold){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);
        t.setGravity(Gravity.CENTER_VERTICAL);
        if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);
        return t;
    }
    private void pad(View v,int a,int b,int c,int d){v.setPadding(dp(a),dp(b),dp(c),dp(d));}
    private Button button(String label,boolean chosen,int size){
        Button b=new Button(this);b.setText(label);b.setAllCaps(false);
        b.setTextSize(size);b.setTextColor(chosen?Color.WHITE:CHARCOAL);
        b.setTypeface(Typeface.DEFAULT,chosen?Typeface.BOLD:Typeface.NORMAL);
        b.setBackgroundDrawable(shape(chosen?GOLD:Color.WHITE,chosen?GOLD:BORDER,9));
        b.setGravity(Gravity.CENTER);
        b.setMinHeight(dp(46));pad(b,5,2,5,2);
        return b;
    }
    private Button action(String s,boolean primary){
        Button b=button(s,primary,18);return b;
    }
    private void fill(LinearLayout root,View child,int weight){
        root.addView(child,new LinearLayout.LayoutParams(0,-1,weight));
    }
    private void line(LinearLayout root){View v=new View(this);v.setBackgroundColor(BORDER);root.addView(v,new LinearLayout.LayoutParams(-1,dp(1)));}
    private void addGrid(LinearLayout root,String[] labels,int columns,int selected,GridPress cb){
        LinearLayout row=null;
        for(int i=0;i<labels.length;i++){
            if(i%columns==0){
                row=horizontal();
                LinearLayout.LayoutParams rp=new LinearLayout.LayoutParams(-1,dp(59));
                rp.setMargins(0,0,0,dp(5));root.addView(row,rp);
            }
            final int value=i+1;
            Button b=button(labels[i],value==selected,labels[i].length()>13?16:(labels[i].length()>7?17:22));
            LinearLayout.LayoutParams bp=new LinearLayout.LayoutParams(0,-1,1);
            bp.setMargins(dp(3),0,dp(3),0);row.addView(b,bp);
            b.setOnClickListener(v->cb.onTap(value));
        }
    }
    private interface GridPress{void onTap(int i);}
    private String queryName(int book){
        Cursor c=db.rawQuery("SELECT name FROM books WHERE id=?",new String[]{String.valueOf(book)});
        String s=c.moveToFirst()?c.getString(0):"Livro";c.close();return s;
    }
    private int maxChapter(int b){
        Cursor c=db.rawQuery("SELECT chapter_count FROM books WHERE id=?",new String[]{String.valueOf(b)});
        int n=c.moveToFirst()?c.getInt(0):1;c.close();return n;
    }
    private int maxVerse(int b,int ch){
        Cursor c=db.rawQuery("SELECT MAX(verse) FROM verses WHERE book_id=? AND chapter=?",new String[]{""+b,""+ch});
        int n=c.moveToFirst()?c.getInt(0):1;c.close();return Math.max(1,n);
    }
    private String verseText(int b,int ch,int v){
        Cursor c=db.rawQuery("SELECT text FROM verses WHERE book_id=? AND chapter=? AND verse=?",new String[]{""+b,""+ch,""+v});
        String s=c.moveToFirst()?c.getString(0):"Versículo não encontrado.";c.close();return s;
    }
    private void applySelection(int b,int ch,int v){
        bookId=b;chapter=ch;verse=v;
        pref.edit().putInt("lastBook",b).putInt("lastChapter",ch).putInt("lastVerse",v).apply();
    }
    private String ref(){return queryName(bookId)+" "+chapter+":"+verse;}
    private void topLine(LinearLayout root,String name){
        LinearLayout bar=horizontal();bar.setBackgroundColor(Color.WHITE);pad(bar,12,5,12,5);
        TextView t=text(name,25,CHARCOAL,true);bar.addView(t,new LinearLayout.LayoutParams(0,dp(52),1));
        Button history=action("ÚLTIMO",false);bar.addView(history,new LinearLayout.LayoutParams(dp(122),dp(46)));
        history.setOnClickListener(v->{
            int b=pref.getInt("lastBook",1),c=pref.getInt("lastChapter",1),k=pref.getInt("lastVerse",1);
            applySelection(b,c,k);showReader();
        });
        Button fav=action("★ FAVORITOS",false);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(dp(160),dp(46));p.leftMargin=dp(7);bar.addView(fav,p);fav.setOnClickListener(v->showFavorites());
        Button info=action("CRÉDITOS",false);p=new LinearLayout.LayoutParams(dp(126),dp(46));p.leftMargin=dp(7);bar.addView(info,p);info.setOnClickListener(v->showCredits());
        root.addView(bar,new LinearLayout.LayoutParams(-1,dp(64)));line(root);
    }
    private void showPicker(){
        screen="picker";
        LinearLayout root=vertical();root.setBackgroundColor(PALE);
        topLine(root,"BÍBLIA OFFLINE  |  BLIVRE");
        LinearLayout search=horizontal();pad(search,10,5,10,5);search.setBackgroundColor(Color.WHITE);
        searchInput=new EditText(this);searchInput.setSingleLine(true);
        searchInput.setTextSize(20);searchInput.setHint("Ex.: João 3:16, Mateus 24 6 ou 'amor'");
        searchInput.setBackgroundDrawable(shape(Color.WHITE,BORDER,9));pad(searchInput,12,3,12,3);
        search.addView(searchInput,new LinearLayout.LayoutParams(0,dp(49),1));
        Button go=action("BUSCAR",true);LinearLayout.LayoutParams gp=new LinearLayout.LayoutParams(dp(142),dp(49));gp.leftMargin=dp(8);
        search.addView(go,gp);go.setOnClickListener(v->search(searchInput.getText().toString()));
        root.addView(search,new LinearLayout.LayoutParams(-1,dp(62)));line(root);

        LinearLayout sections=horizontal();pad(sections,7,7,7,7);
        LinearLayout left=panel("ESCOLHA O LIVRO");LinearLayout center=panel("CAPÍTULOS — "+queryName(bookId));LinearLayout right=panel("VERSÍCULOS — "+chapter);
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-1,4.6f);lp.rightMargin=dp(7);sections.addView(left,lp);
        lp=new LinearLayout.LayoutParams(0,-1,2.8f);lp.rightMargin=dp(7);sections.addView(center,lp);
        lp=new LinearLayout.LayoutParams(0,-1,3.4f);sections.addView(right,lp);
        root.addView(sections,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);

        LinearLayout tabs=horizontal();
        Button at=button("ANTIGO TESTAMENTO 39",testament==0,15);
        Button nt=button("NOVO TESTAMENTO 27",testament==1,15);
        LinearLayout.LayoutParams tp=new LinearLayout.LayoutParams(0,dp(44),1);tp.setMargins(dp(3),0,dp(3),dp(7));tabs.addView(at,tp);
        tp=new LinearLayout.LayoutParams(0,dp(44),1);tp.setMargins(dp(3),0,dp(3),dp(7));tabs.addView(nt,tp);
        left.addView(tabs);
        at.setOnClickListener(v->{testament=0;bookId=1;chapter=1;verse=1;showPicker();});
        nt.setOnClickListener(v->{testament=1;bookId=40;chapter=1;verse=1;showPicker();});
        ScrollView bookScroll=new ScrollView(this);bookScroll.setFillViewport(false);
        LinearLayout bookGrid=vertical();pad(bookGrid,0,0,0,12);bookScroll.addView(bookGrid);
        left.addView(bookScroll,new LinearLayout.LayoutParams(-1,0,1));
        int first=testament==0?1:40,last=testament==0?39:66;
        ArrayList<String> books=new ArrayList<String>();
        for(int i=first;i<=last;i++)books.add(queryName(i));
        addGrid(bookGrid,books.toArray(new String[0]),2,bookId-first+1,index->{bookId=first+index-1;chapter=1;verse=1;showPicker();});

        ScrollView chapScroll=new ScrollView(this);
        LinearLayout chapGrid=vertical();pad(chapGrid,0,4,0,4);chapScroll.addView(chapGrid);
        center.addView(chapScroll,new LinearLayout.LayoutParams(-1,0,1));
        int maxc=maxChapter(bookId);
        String[] chs=new String[maxc];for(int i=0;i<maxc;i++)chs[i]=""+(i+1);
        addGrid(chapGrid,chs,4,chapter,i->{chapter=i;verse=1;showPicker();});

        Button whole=action("LER CAPÍTULO INTEIRO",true);
        LinearLayout.LayoutParams wh=new LinearLayout.LayoutParams(-1,dp(47));wh.bottomMargin=dp(7);right.addView(whole,wh);
        whole.setOnClickListener(v->showChapter());
        ScrollView verseScroll=new ScrollView(this);
        LinearLayout verGrid=vertical();pad(verGrid,0,4,0,8);verseScroll.addView(verGrid);
        right.addView(verseScroll,new LinearLayout.LayoutParams(-1,0,1));
        int maxv=maxVerse(bookId,chapter);
        String[] vs=new String[maxv];for(int i=0;i<maxv;i++)vs[i]=""+(i+1);
        addGrid(verGrid,vs,5,verse,v->{applySelection(bookId,chapter,v);showReader();});
    }
    private LinearLayout panel(String header){
        LinearLayout p=vertical();p.setBackgroundDrawable(shape(Color.WHITE,BORDER,10));pad(p,8,8,8,8);
        TextView title=text(header,17,GOLD_DARK,true);pad(title,5,0,0,4);
        p.addView(title,new LinearLayout.LayoutParams(-1,dp(30)));line(p);return p;
    }
    private static String norm(String s){
        return Normalizer.normalize(s.trim().toLowerCase(Locale.ROOT),Normalizer.Form.NFD).replaceAll("\\p{M}","").replaceAll("[^a-z0-9 ]+"," ").replaceAll("\\s+"," ").trim();
    }
    private int findBook(String q){
        String x=norm(q);
        Cursor c=db.rawQuery("SELECT id,name,abbr FROM books ORDER BY id",null);int partial=-1;
        while(c.moveToNext()){
            String name=norm(c.getString(1)),abbr=norm(c.getString(2));
            if(name.equals(x)||abbr.equals(x)){int r=c.getInt(0);c.close();return r;}
            if((name.startsWith(x)&&x.length()>3)||x.startsWith(name+" "))partial=c.getInt(0);
        }
        c.close();return partial;
    }
    private void search(String term){
        term=term.trim();if(term.isEmpty())return;
        if(searchInput!=null){
            try{((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(searchInput.getWindowToken(),0);}catch(Exception ignore){}
        }
        String normalized=term.replaceAll("\\s*[:.,]\\s*"," ").replaceAll("\\s+"," ").trim();
        Matcher m=Pattern.compile("^(.+?)\\s+(\\d+)\\s+(\\d+)$").matcher(normalized);
        if(m.matches()){
            int b=findBook(m.group(1)),c=Integer.parseInt(m.group(2)),v=Integer.parseInt(m.group(3));
            if(valid(b,c,v)){applySelection(b,c,v);showReader();return;}
        }
        m=Pattern.compile("^(.+?)\\s+(\\d+)$").matcher(normalized);
        if(m.matches()){
            int b=findBook(m.group(1)),c=Integer.parseInt(m.group(2));
            if(b>=1&&c>=1&&c<=maxChapter(b)){bookId=b;chapter=c;verse=1;testament=b<=39?0:1;showChapter();return;}
        }
        int b=findBook(term);
        if(b>0){bookId=b;chapter=1;verse=1;testament=b<=39?0:1;showPicker();return;}
        showWordResults(term);
    }
    private boolean valid(int b,int c,int v){return b>0&&c>0&&c<=maxChapter(b)&&v>0&&v<=maxVerse(b,c);}
    private void showWordResults(String term){
        ArrayList<int[]> refs=new ArrayList<int[]>();
        Cursor c=db.rawQuery("SELECT book_id,chapter,verse FROM verses WHERE text LIKE ? LIMIT 90",new String[]{"%"+term+"%"});
        while(c.moveToNext())refs.add(new int[]{c.getInt(0),c.getInt(1),c.getInt(2)});c.close();
        showList("PESQUISA: "+term,refs);
    }
    private void showFavorites(){
        ArrayList<int[]> refs=new ArrayList<int[]>();
        Cursor c=db.rawQuery("SELECT book_id,chapter,verse FROM favorites ORDER BY book_id,chapter,verse",null);
        while(c.moveToNext())refs.add(new int[]{c.getInt(0),c.getInt(1),c.getInt(2)});c.close();
        showList("VERSÍCULOS FAVORITOS",refs);
    }
    private void showList(String title,ArrayList<int[]> refs){
        screen="list";LinearLayout root=vertical();root.setBackgroundColor(PALE);
        LinearLayout top=horizontal();pad(top,8,4,8,4);top.setBackgroundColor(Color.WHITE);
        Button home=action("‹ LIVROS",true);top.addView(home,new LinearLayout.LayoutParams(dp(145),dp(52)));home.setOnClickListener(v->showPicker());
        TextView tx=text(title+"  ("+refs.size()+")",23,CHARCOAL,true);pad(tx,15,0,0,0);top.addView(tx);
        root.addView(top,new LinearLayout.LayoutParams(-1,dp(63)));line(root);
        ScrollView scroll=new ScrollView(this);LinearLayout list=vertical();pad(list,18,8,18,18);scroll.addView(list);
        if(refs.isEmpty()){TextView empty=text("Nenhum versículo encontrado.",25,GRAY,false);pad(empty,15,25,0,0);list.addView(empty);}
        for(int[] r:refs){
            String name=queryName(r[0])+" "+r[1]+":"+r[2];
            Button item=button(name+"   •   "+shortText(verseText(r[0],r[1],r[2]),125),false,19);
            item.setGravity(Gravity.LEFT|Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,dp(86));ip.bottomMargin=dp(7);list.addView(item,ip);
            item.setOnClickListener(v->{applySelection(r[0],r[1],r[2]);showReader();});
        }
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));setContentView(root);
    }
    private String shortText(String s,int max){return s.length()>max?s.substring(0,max)+"…":s;}
    private boolean isFav(){
        Cursor c=db.rawQuery("SELECT 1 FROM favorites WHERE book_id=? AND chapter=? AND verse=?",new String[]{""+bookId,""+chapter,""+verse});
        boolean f=c.moveToFirst();c.close();return f;
    }
    private void toggleFav(){
        if(isFav())db.delete("favorites","book_id=? AND chapter=? AND verse=?",new String[]{""+bookId,""+chapter,""+verse});
        else {ContentValues x=new ContentValues();x.put("book_id",bookId);x.put("chapter",chapter);x.put("verse",verse);db.insertWithOnConflict("favorites",null,x,SQLiteDatabase.CONFLICT_IGNORE);}
        showReader();
    }
    private void advance(int direction){
        String op=direction>0?">":"<",order=direction>0?"ASC":"DESC";
        String q="SELECT book_id,chapter,verse FROM verses WHERE (book_id "+op+" ?) OR (book_id=? AND chapter "+op+" ?) OR (book_id=? AND chapter=? AND verse "+op+" ?) ORDER BY book_id "+order+", chapter "+order+", verse "+order+" LIMIT 1";
        Cursor c=db.rawQuery(q,new String[]{""+bookId,""+bookId,""+chapter,""+bookId,""+chapter,""+verse});
        if(c.moveToFirst()){applySelection(c.getInt(0),c.getInt(1),c.getInt(2));testament=bookId<=39?0:1;showReader();}
        else Toast.makeText(this,"Fim da Bíblia.",Toast.LENGTH_SHORT).show();
        c.close();
    }
    private void adjustFont(int delta){
        fontSize=Math.max(28,Math.min(70,fontSize+delta));pref.edit().putInt("fontSize",fontSize).apply();
        if(screen.equals("chapter"))showChapter();else showReader();
    }
    private LinearLayout readerTop(String title,boolean chapterMode){
        LinearLayout top=horizontal();top.setBackgroundColor(Color.WHITE);pad(top,9,4,9,4);
        Button home=action("⌂ HOME",true);top.addView(home,new LinearLayout.LayoutParams(dp(127),dp(48)));home.setOnClickListener(v->showPicker());
        TextView ref=text(title,26,CHARCOAL,true);ref.setGravity(Gravity.CENTER);
        top.addView(ref,new LinearLayout.LayoutParams(0,dp(53),1));
        Button mode=action(chapterMode?"VERSÍCULO":"CAPÍTULO",false);
        LinearLayout.LayoutParams mp=new LinearLayout.LayoutParams(dp(135),dp(46));mp.rightMargin=dp(5);
        top.addView(mode,mp);mode.setOnClickListener(v->{if(chapterMode)showReader();else showChapter();});
        Button minus=action("A−",false);top.addView(minus,new LinearLayout.LayoutParams(dp(63),dp(46)));minus.setOnClickListener(v->adjustFont(-3));
        Button plus=action("A+",false);LinearLayout.LayoutParams plusp=new LinearLayout.LayoutParams(dp(63),dp(46));plusp.leftMargin=dp(5);top.addView(plus,plusp);plus.setOnClickListener(v->adjustFont(3));
        return top;
    }
    private void showReader(){
        screen="reader";pref.edit().putInt("lastBook",bookId).putInt("lastChapter",chapter).putInt("lastVerse",verse).apply();
        LinearLayout root=vertical();root.setBackgroundColor(Color.WHITE);
        root.addView(readerTop(ref(),false),new LinearLayout.LayoutParams(-1,dp(62)));line(root);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);
        TextView body=text(verse+"   "+verseText(bookId,chapter,verse),fontSize,CHARCOAL,true);
        body.setGravity(Gravity.CENTER);pad(body,dp(4),15,dp(4),15);
        body.setLineSpacing(dp(4),1.16f);
        scroll.addView(body,new ScrollView.LayoutParams(-1,-1));
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));line(root);
        LinearLayout bottom=horizontal();pad(bottom,10,6,10,6);bottom.setBackgroundColor(Color.WHITE);
        Button prev=action("‹  ANTERIOR",true);bottom.addView(prev,new LinearLayout.LayoutParams(0,dp(53),1));prev.setOnClickListener(v->advance(-1));
        Button star=action(isFav()?"★ SALVO":"☆ FAVORITO",false);
        LinearLayout.LayoutParams sp=new LinearLayout.LayoutParams(dp(185),dp(53));sp.leftMargin=dp(10);sp.rightMargin=dp(10);
        bottom.addView(star,sp);star.setOnClickListener(v->toggleFav());
        Button next=action("PRÓXIMO  ›",true);bottom.addView(next,new LinearLayout.LayoutParams(0,dp(53),1));next.setOnClickListener(v->advance(1));
        root.addView(bottom,new LinearLayout.LayoutParams(-1,dp(65)));
        setContentView(root);
    }
    private void showChapter(){
        screen="chapter";
        LinearLayout root=vertical();root.setBackgroundColor(Color.WHITE);
        root.addView(readerTop(queryName(bookId)+" — Capítulo "+chapter,true),new LinearLayout.LayoutParams(-1,dp(62)));line(root);
        ScrollView scroll=new ScrollView(this);LinearLayout list=vertical();pad(list,30,8,30,18);scroll.addView(list);
        Cursor c=db.rawQuery("SELECT verse,text FROM verses WHERE book_id=? AND chapter=? ORDER BY verse",new String[]{""+bookId,""+chapter});
        while(c.moveToNext()){
            int v=c.getInt(0);String s=c.getString(1);
            TextView item=text(v+"   "+s,Math.max(22,fontSize-15),CHARCOAL,false);
            item.setLineSpacing(dp(5),1.17f);pad(item,25,10,20,12);
            if(v==verse)item.setBackgroundDrawable(shape(Color.rgb(255,249,235),Color.rgb(233,214,170),9));
            LinearLayout.LayoutParams ip=new LinearLayout.LayoutParams(-1,-2);ip.setMargins(0,0,0,dp(7));list.addView(item,ip);
            item.setOnClickListener(x->{applySelection(bookId,chapter,v);showReader();});
        }c.close();
        root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout bottom=horizontal();pad(bottom,10,5,10,5);
        Button prev=action("‹ CAPÍTULO ANTERIOR",false);bottom.addView(prev,new LinearLayout.LayoutParams(0,dp(49),1));prev.setOnClickListener(v->{if(chapter>1){chapter--;verse=1;showChapter();}});
        Button next=action("PRÓXIMO CAPÍTULO ›",true);bottom.addView(next,new LinearLayout.LayoutParams(0,dp(49),1));next.setOnClickListener(v->{if(chapter<maxChapter(bookId)){chapter++;verse=1;showChapter();}});
        root.addView(bottom,new LinearLayout.LayoutParams(-1,dp(60)));
        setContentView(root);
    }
    private void showCredits(){
        new AlertDialog.Builder(this).setTitle("Bíblia Offline — Bíblia Livre (BLIVRE)")
        .setMessage("66 livros da Bíblia Evangélica, armazenados neste tablet.\n\nTexto: Bíblia Livre (BLIVRE), edição Textus Receptus — fevereiro de 2018.\nCopyright © Diego Santos, Mario Sérgio e Marco Teles.\nFonte: https://sites.google.com/site/biblialivre/\nLicença: Creative Commons Atribuição 3.0 Brasil (CC BY 3.0 BR).\n\nEsta tradução continua sujeita a revisões. O aplicativo é independente do Moriah Louvores e funciona sem internet.")
        .setPositiveButton("FECHAR",null).show();
    }
    @Override public void onBackPressed(){if(screen.equals("picker"))super.onBackPressed();else showPicker();}
    @Override protected void onDestroy(){if(db!=null&&db.isOpen())db.close();super.onDestroy();}
}