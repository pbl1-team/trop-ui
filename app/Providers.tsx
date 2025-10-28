"use client"
import {useEffect} from "react";
import {enableMockApi} from "@/mocks/mockApi";

export  default function Providers(props: {children: React.ReactNode}) {
    useEffect(() => {
        if (process.env.NEXT_PUBLIC_USE_MOCKS === "true") {
            enableMockApi({ latency: 300 });
        }
    }, []);
    return (
        <>
            {props.children}
        </>
    )
}