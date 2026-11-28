import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../state";
import { Copy } from "../ui";
export function Folder({title, icon, children}: {title:string; icon:React.ComponentProps<typeof Ionicons>["name"];children:React.ReactNode}) {
 const {colors}=useApp(); const [open,setOpen]=useState(false);
 return <View style={{borderWidth:1,borderColor:colors.line,borderRadius:18,overflow:"hidden"}}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityLabel={title} onPress={()=>setOpen(v=>!v)} style={{padding:18,flexDirection:"row",alignItems:"center",gap:12,backgroundColor:colors.surface}}>
   <Ionicons name={icon} size={22} color={colors.accent}/><View style={{flex:1}}><Copy size={17}>{title}</Copy></View><Ionicons name={open?"chevron-up":"chevron-down"} size={18} color={colors.muted}/>
  </Pressable>
  {open && <View style={{padding:18,gap:16}}>{children}</View>}
 </View>;
}
